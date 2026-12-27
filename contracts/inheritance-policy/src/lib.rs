#![no_std]
//! Inheritance policy for OpenZeppelin smart accounts.
//!
//! Attached to a `CallContract(token)` context rule whose only signer is the
//! heir. The owner's funds never leave the owner's account; this policy only
//! decides when the heir's signature is good enough to transfer that token.
//!
//! The smart account does not check signers itself once a rule has a policy, so
//! `enforce` is the only thing standing between an unsigned call and the funds.

mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractimpl, panic_with_error, symbol_short, Address, Env, MuxedAddress, TryFromVal,
    Vec,
};
use stellar_accounts::{
    policies::Policy,
    smart_account::{ContextRule, ContextRuleType, Signer},
};

pub use types::*;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_EXTEND_TO: u32 = 90 * DAY_IN_LEDGERS;
const TTL_THRESHOLD: u32 = TTL_EXTEND_TO - DAY_IN_LEDGERS;

/// Upper bound on every configurable duration. Keeps a typo from locking the
/// heir out forever and makes the timestamp sums below unable to overflow.
pub const MAX_DURATION: u64 = 10 * 365 * 24 * 60 * 60;

#[contract]
pub struct InheritancePolicy;

#[contractimpl]
impl Policy for InheritancePolicy {
    type AccountParams = PlanParams;

    fn enforce(
        e: &Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        let plan = load(e, &smart_account, context_rule.id);

        if !authenticated_signers.contains(&plan.heir) {
            panic_with_error!(e, PolicyError::HeirSignatureMissing);
        }

        let (to, amount) = parse_transfer(e, &context, &plan.token, &smart_account);

        let now = e.ledger().timestamp();
        let Some(started) = plan.claim_started else {
            panic_with_error!(e, PolicyError::ClaimNotStarted);
        };
        if now < started + plan.challenge_window {
            panic_with_error!(e, PolicyError::ChallengeWindowOpen);
        }
        if now < plan.unlock_at {
            panic_with_error!(e, PolicyError::AgeLocked);
        }

        HeirTransfer {
            smart_account,
            rule_id: context_rule.id,
            to,
            amount,
        }
        .publish(e);
    }

    fn install(
        e: &Env,
        install_params: PlanParams,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();

        let ContextRuleType::CallContract(token) = context_rule.context_type.clone() else {
            panic_with_error!(e, PolicyError::UnsupportedRule);
        };
        if context_rule.signers.len() != 1 {
            panic_with_error!(e, PolicyError::ExactlyOneHeirRequired);
        }
        let heir = context_rule.signers.get_unchecked(0);

        let p = install_params;
        for required in [p.silence_period, p.challenge_window, p.lawyer_fallback] {
            if required == 0 || required > MAX_DURATION {
                panic_with_error!(e, PolicyError::InvalidDuration);
            }
        }
        if p.max_monitor_extension > MAX_DURATION {
            panic_with_error!(e, PolicyError::InvalidDuration);
        }
        reject_heir_as_attester(e, &heir, &p.attester);

        let key = DataKey::Plan(smart_account.clone(), context_rule.id);
        if e.storage().persistent().has(&key) {
            panic_with_error!(e, PolicyError::AlreadyInstalled);
        }

        let now = e.ledger().timestamp();
        let plan = Plan {
            heir,
            token: token.clone(),
            attester: p.attester.clone(),
            monitor: p.monitor.clone(),
            silence_period: p.silence_period,
            challenge_window: p.challenge_window,
            lawyer_fallback: p.lawyer_fallback,
            max_monitor_extension: p.max_monitor_extension,
            unlock_at: p.unlock_at,
            last_check_in: now,
            last_alive: now,
            attested_at: None,
            claim_started: None,
        };
        save(e, &smart_account, context_rule.id, &plan);

        PlanInstalled {
            smart_account,
            rule_id: context_rule.id,
            token,
            params: p,
        }
        .publish(e);
    }

    fn uninstall(e: &Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        load(e, &smart_account, context_rule.id);
        e.storage()
            .persistent()
            .remove(&DataKey::Plan(smart_account.clone(), context_rule.id));
        PlanRemoved {
            smart_account,
            rule_id: context_rule.id,
        }
        .publish(e);
    }
}

#[contractimpl]
impl InheritancePolicy {
    /// Owner proves they are alive. Cancels any pending claim and attestation.
    pub fn check_in(e: &Env, smart_account: Address, rule_id: u32) {
        smart_account.require_auth();
        let mut plan = load(e, &smart_account, rule_id);
        let claim_cancelled = mark_owner_alive(e, &mut plan);
        save(e, &smart_account, rule_id, &plan);
        CheckedIn {
            smart_account,
            rule_id,
            claim_cancelled,
        }
        .publish(e);
    }

    /// Owner sets, replaces or removes the lawyer. Only a living owner can do
    /// this, so it also counts as a check-in.
    pub fn set_attester(e: &Env, smart_account: Address, rule_id: u32, attester: Option<Address>) {
        smart_account.require_auth();
        let mut plan = load(e, &smart_account, rule_id);
        reject_heir_as_attester(e, &plan.heir, &attester);
        plan.attester = attester.clone();
        let claim_cancelled = mark_owner_alive(e, &mut plan);
        save(e, &smart_account, rule_id, &plan);
        AttesterChanged {
            smart_account,
            rule_id,
            attester,
            claim_cancelled,
        }
        .publish(e);
    }

    /// Lawyer confirms the owner has died or is incapacitated. This only
    /// satisfies the lawyer condition; it never shortens a timer.
    pub fn attest(e: &Env, smart_account: Address, rule_id: u32) {
        let mut plan = load(e, &smart_account, rule_id);
        let Some(attester) = plan.attester.clone() else {
            panic_with_error!(e, PolicyError::NoAttester);
        };
        attester.require_auth();

        let now = e.ledger().timestamp();
        if attestation_is_current(&plan) {
            panic_with_error!(e, PolicyError::AlreadyAttested);
        }
        // Ledgers can share a timestamp, and an attestation must be strictly
        // later than the last sign of life to count.
        if now <= plan.last_alive {
            panic_with_error!(e, PolicyError::OwnerJustActive);
        }
        plan.attested_at = Some(now);
        save(e, &smart_account, rule_id, &plan);
        Attested {
            smart_account,
            rule_id,
            attester,
        }
        .publish(e);
    }

    /// Opens the challenge window. Anyone may call it once the owner has been
    /// silent long enough and the lawyer condition holds.
    pub fn start_claim(e: &Env, smart_account: Address, rule_id: u32) {
        let mut plan = load(e, &smart_account, rule_id);
        let now = e.ledger().timestamp();
        if plan.claim_started.is_some() {
            panic_with_error!(e, PolicyError::ClaimAlreadyStarted);
        }
        if !silence_passed(&plan, now) {
            panic_with_error!(e, PolicyError::OwnerNotSilent);
        }
        if !lawyer_ok(&plan, now) {
            panic_with_error!(e, PolicyError::AttestationRequired);
        }
        plan.claim_started = Some(now);
        save(e, &smart_account, rule_id, &plan);
        let transfer_from = transfer_allowed_from(&plan, now);
        ClaimStarted {
            smart_account,
            rule_id,
            transfer_from,
        }
        .publish(e);
    }

    /// Monitor reports activity seen elsewhere. Can only postpone, never past
    /// `last_check_in + max_monitor_extension`, and never during a claim.
    pub fn record_activity(e: &Env, smart_account: Address, rule_id: u32) {
        let mut plan = load(e, &smart_account, rule_id);
        let Some(monitor) = plan.monitor.clone() else {
            panic_with_error!(e, PolicyError::NoMonitor);
        };
        monitor.require_auth();

        if plan.claim_started.is_some() {
            panic_with_error!(e, PolicyError::ClaimAlreadyStarted);
        }
        let cap = plan.last_check_in + plan.max_monitor_extension;
        let alive = e.ledger().timestamp().min(cap);
        if alive <= plan.last_alive {
            panic_with_error!(e, PolicyError::MonitorCapReached);
        }
        plan.last_alive = alive;
        save(e, &smart_account, rule_id, &plan);
        ActivityRecorded {
            smart_account,
            rule_id,
            last_alive: alive,
        }
        .publish(e);
    }

    pub fn get_status(e: &Env, smart_account: Address, rule_id: u32) -> PlanStatus {
        let plan = load(e, &smart_account, rule_id);
        let now = e.ledger().timestamp();
        PlanStatus {
            silence_ends_at: plan.last_alive + plan.silence_period,
            attested: attestation_is_current(&plan),
            can_start_claim: plan.claim_started.is_none()
                && silence_passed(&plan, now)
                && lawyer_ok(&plan, now),
            transfer_allowed_from: plan.claim_started.map(|s| transfer_allowed_from(&plan, s)),
            plan,
        }
    }
}

fn load(e: &Env, smart_account: &Address, rule_id: u32) -> Plan {
    e.storage()
        .persistent()
        .get(&DataKey::Plan(smart_account.clone(), rule_id))
        .unwrap_or_else(|| panic_with_error!(e, PolicyError::NotInstalled))
}

fn save(e: &Env, smart_account: &Address, rule_id: u32, plan: &Plan) {
    let key = DataKey::Plan(smart_account.clone(), rule_id);
    e.storage().persistent().set(&key, plan);
    e.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    e.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

/// Returns whether a pending claim was cancelled.
fn mark_owner_alive(e: &Env, plan: &mut Plan) -> bool {
    let now = e.ledger().timestamp();
    plan.last_check_in = now;
    plan.last_alive = now;
    plan.attested_at = None;
    plan.claim_started.take().is_some()
}

fn silence_passed(plan: &Plan, now: u64) -> bool {
    now >= plan.last_alive + plan.silence_period
}

fn attestation_is_current(plan: &Plan) -> bool {
    plan.attested_at.is_some_and(|at| at > plan.last_alive)
}

fn lawyer_ok(plan: &Plan, now: u64) -> bool {
    plan.attester.is_none()
        || attestation_is_current(plan)
        || now >= plan.last_alive + plan.silence_period + plan.lawyer_fallback
}

fn transfer_allowed_from(plan: &Plan, claim_started: u64) -> u64 {
    (claim_started + plan.challenge_window).max(plan.unlock_at)
}

fn reject_heir_as_attester(e: &Env, heir: &Signer, attester: &Option<Address>) {
    if let (Signer::Delegated(heir), Some(attester)) = (heir, attester) {
        if heir == attester {
            panic_with_error!(e, PolicyError::HeirCannotAttest);
        }
    }
}

/// Accepts only `token.transfer(smart_account, to, amount > 0)`.
fn parse_transfer(
    e: &Env,
    context: &Context,
    token: &Address,
    smart_account: &Address,
) -> (MuxedAddress, i128) {
    let Context::Contract(ContractContext {
        contract,
        fn_name,
        args,
    }) = context
    else {
        panic_with_error!(e, PolicyError::OnlyTransferAllowed);
    };
    if contract != token {
        panic_with_error!(e, PolicyError::WrongToken);
    }
    if *fn_name != symbol_short!("transfer") || args.len() != 3 {
        panic_with_error!(e, PolicyError::OnlyTransferAllowed);
    }
    let from = Address::try_from_val(e, &args.get_unchecked(0));
    if from.ok().as_ref() != Some(smart_account) {
        panic_with_error!(e, PolicyError::WrongSource);
    }
    let to = MuxedAddress::try_from_val(e, &args.get_unchecked(1));
    let amount = i128::try_from_val(e, &args.get_unchecked(2));
    match (to, amount) {
        (Ok(to), Ok(amount)) if amount > 0 => (to, amount),
        _ => panic_with_error!(e, PolicyError::InvalidTransfer),
    }
}
