extern crate std;

use soroban_sdk::{
    auth::{Context, ContractContext, CustomAccountInterface},
    contract, contractimpl,
    crypto::Hash,
    map, symbol_short,
    testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke},
    vec, Address, Bytes, BytesN, Env, IntoVal, Map, String, Symbol, Val, Vec,
};
use stellar_accounts::{
    smart_account::{
        do_check_auth, AuthDigestPreimage, AuthPayload, ContextRule, ContextRuleType, Signer,
        SmartAccount, SmartAccountError,
    },
    verifiers::Verifier,
};

use crate::{InheritancePolicy, InheritancePolicyClient, PlanParams, PolicyError, MAX_DURATION};

const T0: u64 = 1_800_000_000;
const SILENCE: u64 = 1_000;
const CHALLENGE: u64 = 300;
const FALLBACK: u64 = 5_000;
const MONITOR_CAP: u64 = 700;

const OWNER_RULE: u32 = 0;
const HEIR_RULE: u32 = 1;

/// The real OpenZeppelin account logic, so these tests go through the same
/// signer filtering and policy dispatch as the deployed account.
#[contract]
struct Account;

#[contractimpl]
impl Account {
    pub fn __constructor(e: &Env, owner: Signer) {
        stellar_accounts::smart_account::add_context_rule(
            e,
            &ContextRuleType::Default,
            &String::from_str(e, "owner"),
            None,
            &vec![e, owner],
            &Map::new(e),
        );
    }
}

#[contractimpl]
impl CustomAccountInterface for Account {
    type Error = SmartAccountError;
    type Signature = AuthPayload;

    fn __check_auth(
        e: Env,
        payload: Hash<32>,
        signatures: AuthPayload,
        contexts: Vec<Context>,
    ) -> Result<(), SmartAccountError> {
        do_check_auth(&e, &payload, &signatures, &contexts)
    }
}

#[contractimpl(contracttrait)]
impl SmartAccount for Account {}

/// Stand-in for the WebAuthn verifier: a signature is valid when it equals the
/// key. Real passkey signatures are exercised on testnet, not here.
#[contract]
struct StubVerifier;

#[contractimpl]
impl Verifier for StubVerifier {
    type KeyData = Bytes;
    type SigData = Bytes;

    fn verify(_e: &Env, _hash: Bytes, key: Bytes, sig: Bytes) -> bool {
        key == sig
    }
    fn canonicalize_key(_e: &Env, key: Bytes) -> Bytes {
        key
    }
    fn batch_canonicalize_key(_e: &Env, keys: Vec<Bytes>) -> Vec<Bytes> {
        keys
    }
}

struct T {
    e: Env,
    policy: Address,
    account: Address,
    token: Address,
    verifier: Address,
    owner: Signer,
    heir: Signer,
    lawyer: Address,
    monitor: Address,
}

fn key(e: &Env, verifier: &Address, n: u8) -> Signer {
    Signer::External(verifier.clone(), Bytes::from_array(e, &[n; 65]))
}

fn sig_for(e: &Env, s: &Signer) -> Bytes {
    match s {
        Signer::External(_, k) => k.clone(),
        Signer::Delegated(_) => Bytes::new(e),
    }
}

impl T {
    fn base() -> T {
        let e = Env::default();
        e.mock_all_auths();
        e.ledger().set_timestamp(T0);
        let verifier = e.register(StubVerifier, ());
        let owner = key(&e, &verifier, 1);
        T {
            policy: e.register(InheritancePolicy, ()),
            account: e.register(Account, (owner.clone(),)),
            token: e
                .register_stellar_asset_contract_v2(Address::generate(&e))
                .address(),
            heir: key(&e, &verifier, 2),
            lawyer: Address::generate(&e),
            monitor: Address::generate(&e),
            owner,
            verifier,
            e,
        }
    }

    fn params(&self) -> PlanParams {
        PlanParams {
            attester: None,
            monitor: Some(self.monitor.clone()),
            silence_period: SILENCE,
            challenge_window: CHALLENGE,
            lawyer_fallback: FALLBACK,
            max_monitor_extension: MONITOR_CAP,
            unlock_at: 0,
        }
    }

    fn with(f: impl FnOnce(&T, &mut PlanParams)) -> T {
        let t = T::base();
        let mut p = t.params();
        f(&t, &mut p);
        let rule = t.add_rule(ContextRuleType::CallContract(t.token.clone()), &t.heir, p);
        assert_eq!(rule.id, HEIR_RULE);
        t
    }

    fn new() -> T {
        T::with(|_, _| {})
    }

    fn with_lawyer() -> T {
        T::with(|t, p| p.attester = Some(t.lawyer.clone()))
    }

    fn add_rule(&self, ty: ContextRuleType, heir: &Signer, p: PlanParams) -> ContextRule {
        let policies: Map<Address, Val> = map![&self.e, (self.policy.clone(), p.into_val(&self.e))];
        AccountClient::new(&self.e, &self.account).add_context_rule(
            &ty,
            &String::from_str(&self.e, "heir"),
            &None,
            &vec![&self.e, heir.clone()],
            &policies,
        )
    }

    fn c(&self) -> InheritancePolicyClient<'_> {
        InheritancePolicyClient::new(&self.e, &self.policy)
    }

    fn rule(&self) -> ContextRule {
        AccountClient::new(&self.e, &self.account).get_context_rule(&HEIR_RULE)
    }

    fn at(&self, offset: u64) {
        self.e.ledger().set_timestamp(T0 + offset);
    }

    fn ctx(&self, contract: &Address, f: &str, args: Vec<Val>) -> Context {
        Context::Contract(ContractContext {
            contract: contract.clone(),
            fn_name: Symbol::new(&self.e, f),
            args,
        })
    }

    fn transfer(&self) -> Context {
        self.transfer_of(&self.token, &self.account, 5)
    }

    fn transfer_of(&self, token: &Address, from: &Address, amount: i128) -> Context {
        let to = Address::generate(&self.e);
        self.ctx(
            token,
            "transfer",
            (from.clone(), to, amount).into_val(&self.e),
        )
    }

    /// Calls the policy directly, which exposes the exact error.
    fn enforce(&self, signers: Vec<Signer>, ctx: Context) -> Result<(), PolicyError> {
        self.c()
            .try_enforce(&ctx, &signers, &self.rule(), &self.account)
            .map(|_| ())
            .map_err(|err| {
                err.expect("contract error, not a host failure")
                    .into_policy()
            })
    }

    fn heir_enforce(&self, ctx: Context) -> Result<(), PolicyError> {
        self.enforce(vec![&self.e, self.heir.clone()], ctx)
    }

    /// Full path: the account authenticates signatures, then asks the policy.
    fn check_auth(&self, signers: &[&Signer], rule_id: u32, ctx: Context) -> bool {
        let mut sigs = Map::new(&self.e);
        for s in signers {
            sigs.set((*s).clone(), sig_for(&self.e, s));
        }
        self.check_auth_raw(sigs, rule_id, ctx)
    }

    fn check_auth_raw(&self, signers: Map<Signer, Bytes>, rule_id: u32, ctx: Context) -> bool {
        let payload = AuthPayload {
            signers,
            context_rule_ids: vec![&self.e, rule_id],
        };
        self.e
            .try_invoke_contract_check_auth::<SmartAccountError>(
                &self.account,
                &BytesN::from_array(&self.e, &[7; 32]),
                payload.into_val(&self.e),
                &vec![&self.e, ctx],
            )
            .is_ok()
    }

    /// Silent owner, claim started, challenge window over.
    fn make_claimable(&self) {
        self.at(SILENCE);
        self.c().start_claim(&self.account, &HEIR_RULE);
        self.at(SILENCE + CHALLENGE);
    }
}

trait IntoPolicy {
    fn into_policy(self) -> PolicyError;
}
impl IntoPolicy for soroban_sdk::Error {
    fn into_policy(self) -> PolicyError {
        PolicyError::try_from(self).expect("a PolicyError code")
    }
}

macro_rules! assert_err {
    ($call:expr, $err:expr) => {
        assert_eq!($call.unwrap_err().unwrap(), $err.into())
    };
}

// ---- the path that must work

#[test]
fn heir_can_transfer_after_silence_and_challenge() {
    let t = T::new();
    t.make_claimable();
    assert_eq!(t.heir_enforce(t.transfer()), Ok(()));
    assert!(t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
}

#[test]
fn owner_is_never_restricted_by_the_plan() {
    let t = T::new();
    assert!(t.check_auth(&[&t.owner], OWNER_RULE, t.transfer()));
    t.make_claimable();
    assert!(t.check_auth(&[&t.owner], OWNER_RULE, t.transfer()));
}

// ---- signers

#[test]
fn no_signer_is_rejected() {
    let t = T::new();
    t.make_claimable();
    assert_eq!(
        t.enforce(vec![&t.e], t.transfer()),
        Err(PolicyError::HeirSignatureMissing)
    );
    assert!(!t.check_auth(&[], HEIR_RULE, t.transfer()));
}

#[test]
fn wrong_signer_is_rejected() {
    let t = T::new();
    t.make_claimable();
    let stranger = key(&t.e, &t.verifier, 9);
    assert_eq!(
        t.enforce(vec![&t.e, stranger.clone()], t.transfer()),
        Err(PolicyError::HeirSignatureMissing)
    );
    assert!(!t.check_auth(&[&stranger], HEIR_RULE, t.transfer()));
    assert!(!t.check_auth(&[&t.owner], HEIR_RULE, t.transfer()));
}

#[test]
fn forged_heir_signature_is_rejected() {
    let t = T::new();
    t.make_claimable();
    let forged = map![&t.e, (t.heir.clone(), Bytes::from_array(&t.e, &[0; 65]))];
    assert!(!t.check_auth_raw(forged, HEIR_RULE, t.transfer()));
}

#[test]
fn signer_added_to_the_rule_later_cannot_claim() {
    let t = T::new();
    let extra = key(&t.e, &t.verifier, 3);
    AccountClient::new(&t.e, &t.account).add_signer(&HEIR_RULE, &extra);
    t.make_claimable();
    assert!(!t.check_auth(&[&extra], HEIR_RULE, t.transfer()));
    assert!(t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
}

// ---- timing, at the exact boundary

#[test]
fn claim_cannot_start_before_silence() {
    let t = T::new();
    t.at(SILENCE - 1);
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::OwnerNotSilent
    );
    assert!(!t.c().get_status(&t.account, &HEIR_RULE).can_start_claim);
    t.at(SILENCE);
    assert!(t.c().get_status(&t.account, &HEIR_RULE).can_start_claim);
    t.c().start_claim(&t.account, &HEIR_RULE);
}

#[test]
fn silence_alone_does_not_allow_transfer() {
    let t = T::new();
    t.at(SILENCE * 100);
    assert_eq!(
        t.heir_enforce(t.transfer()),
        Err(PolicyError::ClaimNotStarted)
    );
    assert!(!t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
}

#[test]
fn transfer_is_rejected_inside_challenge_window() {
    let t = T::new();
    t.at(SILENCE);
    t.c().start_claim(&t.account, &HEIR_RULE);
    t.at(SILENCE + CHALLENGE - 1);
    assert_eq!(
        t.heir_enforce(t.transfer()),
        Err(PolicyError::ChallengeWindowOpen)
    );
    assert!(!t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
    t.at(SILENCE + CHALLENGE);
    assert_eq!(t.heir_enforce(t.transfer()), Ok(()));
}

#[test]
fn transfer_is_rejected_before_unlock_date() {
    let unlock = 50_000;
    let t = T::with(|_, p| p.unlock_at = T0 + unlock);
    t.make_claimable();
    let status = t.c().get_status(&t.account, &HEIR_RULE);
    assert_eq!(status.transfer_allowed_from, Some(T0 + unlock));
    t.at(unlock - 1);
    assert_eq!(t.heir_enforce(t.transfer()), Err(PolicyError::AgeLocked));
    assert!(!t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
    t.at(unlock);
    assert_eq!(t.heir_enforce(t.transfer()), Ok(()));
}

#[test]
fn second_start_is_rejected() {
    let t = T::new();
    t.at(SILENCE);
    t.c().start_claim(&t.account, &HEIR_RULE);
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::ClaimAlreadyStarted
    );
}

// ---- veto

#[test]
fn check_in_cancels_a_claim_even_after_the_window() {
    let t = T::new();
    t.make_claimable();
    t.c().check_in(&t.account, &HEIR_RULE);
    assert_eq!(
        t.heir_enforce(t.transfer()),
        Err(PolicyError::ClaimNotStarted)
    );
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::OwnerNotSilent
    );
}

// ---- lawyer

#[test]
fn lawyer_required_but_absent_blocks_until_fallback() {
    let t = T::with_lawyer();
    t.at(SILENCE + FALLBACK - 1);
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::AttestationRequired
    );
    t.at(SILENCE + FALLBACK);
    t.c().start_claim(&t.account, &HEIR_RULE);
}

#[test]
fn attestation_satisfies_lawyer_but_not_silence() {
    let t = T::with_lawyer();
    t.at(1);
    t.c().attest(&t.account, &HEIR_RULE);
    t.at(SILENCE - 1);
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::OwnerNotSilent
    );
    t.at(SILENCE);
    t.c().start_claim(&t.account, &HEIR_RULE);
}

#[test]
fn attestation_from_before_a_check_in_does_not_count() {
    let t = T::with_lawyer();
    t.at(10);
    t.c().attest(&t.account, &HEIR_RULE);
    t.at(20);
    t.c().check_in(&t.account, &HEIR_RULE);
    t.at(20 + SILENCE);
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::AttestationRequired
    );
}

#[test]
fn attestation_from_before_monitor_activity_does_not_count() {
    let t = T::with_lawyer();
    t.at(10);
    t.c().attest(&t.account, &HEIR_RULE);
    t.at(20);
    t.c().record_activity(&t.account, &HEIR_RULE);
    t.at(20 + SILENCE);
    assert_err!(
        t.c().try_start_claim(&t.account, &HEIR_RULE),
        PolicyError::AttestationRequired
    );
    t.c().attest(&t.account, &HEIR_RULE);
    t.c().start_claim(&t.account, &HEIR_RULE);
}

#[test]
fn attest_rejects_repeats_same_second_and_missing_lawyer() {
    let t = T::with_lawyer();
    assert_err!(
        t.c().try_attest(&t.account, &HEIR_RULE),
        PolicyError::OwnerJustActive
    );
    t.at(1);
    t.c().attest(&t.account, &HEIR_RULE);
    assert_err!(
        t.c().try_attest(&t.account, &HEIR_RULE),
        PolicyError::AlreadyAttested
    );

    let t = T::new();
    t.at(1);
    assert_err!(
        t.c().try_attest(&t.account, &HEIR_RULE),
        PolicyError::NoAttester
    );
}

#[test]
fn replacing_the_lawyer_discards_their_attestation_and_any_claim() {
    let t = T::with_lawyer();
    t.at(1);
    t.c().attest(&t.account, &HEIR_RULE);
    t.make_claimable();
    t.c()
        .set_attester(&t.account, &HEIR_RULE, &Some(Address::generate(&t.e)));
    let s = t.c().get_status(&t.account, &HEIR_RULE);
    assert!(!s.attested);
    assert_eq!(s.plan.claim_started, None);
    assert_eq!(
        t.heir_enforce(t.transfer()),
        Err(PolicyError::ClaimNotStarted)
    );
}

#[test]
fn heir_cannot_be_the_lawyer() {
    let t = T::base();
    let person = Address::generate(&t.e);
    let heir = Signer::Delegated(person.clone());
    let rule = t.add_rule(
        ContextRuleType::CallContract(t.token.clone()),
        &heir,
        t.params(),
    );
    assert_err!(
        t.c().try_set_attester(&t.account, &rule.id, &Some(person)),
        PolicyError::HeirCannotAttest
    );
}

// ---- monitor

#[test]
fn monitor_postpones_only_up_to_its_cap() {
    let t = T::new();
    t.at(400);
    t.c().record_activity(&t.account, &HEIR_RULE);
    assert_eq!(
        t.c().get_status(&t.account, &HEIR_RULE).plan.last_alive,
        T0 + 400
    );
    t.at(900);
    t.c().record_activity(&t.account, &HEIR_RULE);
    assert_eq!(
        t.c().get_status(&t.account, &HEIR_RULE).plan.last_alive,
        T0 + MONITOR_CAP
    );
    t.at(1_000);
    assert_err!(
        t.c().try_record_activity(&t.account, &HEIR_RULE),
        PolicyError::MonitorCapReached
    );
    t.at(MONITOR_CAP + SILENCE);
    t.c().start_claim(&t.account, &HEIR_RULE);
}

#[test]
fn monitor_cannot_act_during_a_claim_or_when_absent() {
    let t = T::with(|_, p| p.max_monitor_extension = MAX_DURATION);
    t.at(SILENCE);
    t.c().start_claim(&t.account, &HEIR_RULE);
    assert_err!(
        t.c().try_record_activity(&t.account, &HEIR_RULE),
        PolicyError::ClaimAlreadyStarted
    );

    let t = T::with(|_, p| p.monitor = None);
    t.at(1);
    assert_err!(
        t.c().try_record_activity(&t.account, &HEIR_RULE),
        PolicyError::NoMonitor
    );
}

// ---- what the heir may do

#[test]
fn heir_can_only_transfer_the_named_token_from_this_account() {
    let t = T::new();
    t.make_claimable();
    let e = &t.e;
    let other = Address::generate(e);
    let acct = t.account.clone();

    let approve = t.ctx(
        &t.token,
        "approve",
        (acct.clone(), other.clone(), 5i128, 99u32).into_val(e),
    );
    let transfer_from = t.ctx(
        &t.token,
        "transfer_from",
        (acct.clone(), acct.clone(), other.clone(), 5i128).into_val(e),
    );
    let burn = t.ctx(&t.token, "burn", (acct.clone(), 5i128).into_val(e));
    for ctx in [approve, transfer_from, burn] {
        assert_eq!(
            t.heir_enforce(ctx.clone()),
            Err(PolicyError::OnlyTransferAllowed)
        );
        assert!(!t.check_auth(&[&t.heir], HEIR_RULE, ctx));
    }

    let wrong_token = t.transfer_of(&other, &acct, 5);
    assert_eq!(
        t.heir_enforce(wrong_token.clone()),
        Err(PolicyError::WrongToken)
    );
    assert!(!t.check_auth(&[&t.heir], HEIR_RULE, wrong_token));

    let wrong_from = t.transfer_of(&t.token, &other, 5);
    assert_eq!(
        t.heir_enforce(wrong_from.clone()),
        Err(PolicyError::WrongSource)
    );
    assert!(!t.check_auth(&[&t.heir], HEIR_RULE, wrong_from));

    for amount in [0, -1] {
        assert_eq!(
            t.heir_enforce(t.transfer_of(&t.token, &acct, amount)),
            Err(PolicyError::InvalidTransfer)
        );
    }
}

#[test]
fn heir_cannot_manage_the_plan_or_the_account() {
    let t = T::new();
    t.make_claimable();
    let none: Vec<Val> = vec![&t.e];
    for f in [
        "check_in",
        "set_attester",
        "install",
        "uninstall",
        "enforce",
    ] {
        let ctx = t.ctx(&t.policy, f, none.clone());
        assert!(
            !t.check_auth(&[&t.heir], HEIR_RULE, ctx.clone()),
            "{f} via heir rule"
        );
        assert!(
            !t.check_auth(&[&t.heir], OWNER_RULE, ctx.clone()),
            "{f} via owner rule"
        );
        assert!(t.check_auth(&[&t.owner], OWNER_RULE, ctx), "{f} as owner");
    }
    for f in [
        "add_context_rule",
        "remove_context_rule",
        "add_signer",
        "add_policy",
    ] {
        let ctx = t.ctx(&t.account, f, none.clone());
        assert!(
            !t.check_auth(&[&t.heir], HEIR_RULE, ctx.clone()),
            "{f} via heir rule"
        );
        assert!(
            !t.check_auth(&[&t.heir], OWNER_RULE, ctx),
            "{f} via owner rule"
        );
    }
}

#[test]
fn lawyer_and_monitor_cannot_transfer() {
    let t = T::with_lawyer();
    t.at(1);
    t.c().attest(&t.account, &HEIR_RULE);
    t.make_claimable();
    for who in [&t.lawyer, &t.monitor] {
        let signer = Signer::Delegated(who.clone());
        assert_eq!(
            t.enforce(vec![&t.e, signer.clone()], t.transfer()),
            Err(PolicyError::HeirSignatureMissing)
        );
        assert!(!t.check_auth(&[&signer], HEIR_RULE, t.transfer()));
    }
}

// ---- who must authorise each call

#[test]
fn every_privileged_call_needs_authorisation() {
    let t = T::with_lawyer();
    t.at(1);
    let (c, rule) = (t.c(), t.rule());
    t.e.set_auths(&[]);
    assert!(c.try_check_in(&t.account, &HEIR_RULE).is_err());
    assert!(c.try_set_attester(&t.account, &HEIR_RULE, &None).is_err());
    assert!(c.try_attest(&t.account, &HEIR_RULE).is_err());
    assert!(c.try_record_activity(&t.account, &HEIR_RULE).is_err());
    assert!(c.try_uninstall(&rule, &t.account).is_err());
    let fresh = ContextRule { id: 77, ..rule };
    assert!(c.try_install(&t.params(), &fresh, &t.account).is_err());

    t.e.mock_all_auths();
    c.record_activity(&t.account, &HEIR_RULE);
    c.check_in(&t.account, &HEIR_RULE);
    c.install(&t.params(), &fresh, &t.account);
}

#[test]
fn another_persons_authorisation_is_not_enough() {
    let t = T::with_lawyer();
    t.at(1);
    let try_as = |who: &Address, f: &'static str| {
        let args: Vec<Val> = (t.account.clone(), HEIR_RULE).into_val(&t.e);
        let invoke = MockAuthInvoke {
            contract: &t.policy,
            fn_name: f,
            args,
            sub_invokes: &[],
        };
        let auths = [MockAuth {
            address: who,
            invoke: &invoke,
        }];
        let c = t.c();
        let c = c.mock_auths(&auths);
        match f {
            "attest" => c.try_attest(&t.account, &HEIR_RULE).is_ok(),
            "check_in" => c.try_check_in(&t.account, &HEIR_RULE).is_ok(),
            _ => c.try_record_activity(&t.account, &HEIR_RULE).is_ok(),
        }
    };
    let stranger = Address::generate(&t.e);
    for f in ["attest", "check_in", "record_activity"] {
        assert!(!try_as(&stranger, f), "{f} as stranger");
    }
    assert!(!try_as(&t.monitor, "attest"));
    assert!(!try_as(&t.lawyer, "record_activity"));
    assert!(!try_as(&t.lawyer, "check_in"));
    assert!(try_as(&t.lawyer, "attest"));
}

#[test]
fn anyone_can_start_a_due_claim() {
    let t = T::new();
    t.at(SILENCE);
    t.e.set_auths(&[]);
    t.c().start_claim(&t.account, &HEIR_RULE);
}

// ---- installation and isolation

#[test]
fn install_rejects_unsafe_setups() {
    let t = T::new();
    let base = t.rule();
    let try_install = |id: u32, f: &dyn Fn(&mut ContextRule, &mut PlanParams)| {
        let (mut r, mut p) = (ContextRule { id, ..base.clone() }, t.params());
        f(&mut r, &mut p);
        t.c()
            .try_install(&p, &r, &t.account)
            .map(|_| ())
            .map_err(|e| e.unwrap().into_policy())
    };
    assert_eq!(
        try_install(HEIR_RULE, &|_, _| {}),
        Err(PolicyError::AlreadyInstalled)
    );
    assert_eq!(
        try_install(9, &|r, _| r.context_type = ContextRuleType::Default),
        Err(PolicyError::UnsupportedRule)
    );
    assert_eq!(
        try_install(9, &|r, _| r.signers = vec![&t.e]),
        Err(PolicyError::ExactlyOneHeirRequired)
    );
    assert_eq!(
        try_install(9, &|r, _| r.signers.push_back(t.owner.clone())),
        Err(PolicyError::ExactlyOneHeirRequired)
    );
    type Tweak<'a> = &'a dyn Fn(&mut ContextRule, &mut PlanParams);
    let bad: [Tweak; 5] = [
        &|_, p| p.silence_period = 0,
        &|_, p| p.challenge_window = 0,
        &|_, p| p.lawyer_fallback = 0,
        &|_, p| p.silence_period = MAX_DURATION + 1,
        &|_, p| p.max_monitor_extension = u64::MAX,
    ];
    for f in bad {
        assert_eq!(try_install(9, f), Err(PolicyError::InvalidDuration));
    }
    assert_eq!(try_install(9, &|_, _| {}), Ok(()));
}

#[test]
fn state_is_separate_per_rule_and_per_account() {
    let t = T::new();
    let heir2 = key(&t.e, &t.verifier, 5);
    let r2 = t.add_rule(
        ContextRuleType::CallContract(t.token.clone()),
        &heir2,
        t.params(),
    );
    let other_account = t.e.register(Account, (t.owner.clone(),));

    t.make_claimable();
    assert!(t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
    // Rule 2 has no started claim, and heir 1 is not its heir.
    assert!(!t.check_auth(&[&heir2], r2.id, t.transfer()));
    assert!(!t.check_auth(&[&t.heir], r2.id, t.transfer()));
    assert!(!t.check_auth(&[&heir2], HEIR_RULE, t.transfer()));
    // The same rule id on another account has no plan at all.
    assert_err!(
        t.c().try_enforce(
            &t.transfer(),
            &vec![&t.e, t.heir.clone()],
            &t.rule(),
            &other_account
        ),
        PolicyError::NotInstalled
    );
}

#[test]
fn removing_the_rule_removes_the_plan() {
    let t = T::new();
    t.make_claimable();
    AccountClient::new(&t.e, &t.account).remove_context_rule(&HEIR_RULE);
    assert_err!(
        t.c().try_get_status(&t.account, &HEIR_RULE),
        PolicyError::NotInstalled
    );
    assert!(!t.check_auth(&[&t.heir], HEIR_RULE, t.transfer()));
}

// ---- random ordering against an independent model of the claim rule

// Split by seed range so the test runner can spread the work over cores.
#[test]
fn random_sequences_match_the_written_rule_a() {
    check_random_sequences(1..=10);
}
#[test]
fn random_sequences_match_the_written_rule_b() {
    check_random_sequences(11..=20);
}
#[test]
fn random_sequences_match_the_written_rule_c() {
    check_random_sequences(21..=30);
}
#[test]
fn random_sequences_match_the_written_rule_d() {
    check_random_sequences(31..=40);
}

fn check_random_sequences(seeds: core::ops::RangeInclusive<u64>) {
    let mut transfers_allowed = 0;
    for seed in seeds {
        let t = T::with_lawyer();
        let mut rng = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let mut next = |n: u64| {
            rng ^= rng << 13;
            rng ^= rng >> 7;
            rng ^= rng << 17;
            rng % n
        };
        let (mut now, mut checked, mut alive) = (0u64, 0u64, 0u64);
        let (mut attested, mut started): (Option<u64>, Option<u64>) = (None, None);

        for _ in 0..40 {
            now += [0, 1, 150, CHALLENGE, SILENCE][next(5) as usize];
            t.at(now);
            let current = attested.is_some_and(|a| a > alive);
            match next(8) {
                0 => {
                    t.c().check_in(&t.account, &HEIR_RULE);
                    (checked, alive, attested, started) = (now, now, None, None);
                }
                1 | 2 => {
                    let want = !current && now > alive;
                    assert_eq!(t.c().try_attest(&t.account, &HEIR_RULE).is_ok(), want);
                    if want {
                        attested = Some(now);
                    }
                }
                3 => {
                    let to = now.min(checked + MONITOR_CAP);
                    let want = started.is_none() && to > alive;
                    assert_eq!(
                        t.c().try_record_activity(&t.account, &HEIR_RULE).is_ok(),
                        want
                    );
                    if want {
                        alive = to;
                    }
                }
                _ => {
                    let silent = now >= alive + SILENCE;
                    let lawyer = current || now >= alive + SILENCE + FALLBACK;
                    let want = started.is_none() && silent && lawyer;
                    assert_eq!(t.c().try_start_claim(&t.account, &HEIR_RULE).is_ok(), want);
                    if want {
                        started = Some(now);
                    }
                }
            }
            let want = started.is_some_and(|s| now >= s + CHALLENGE);
            assert_eq!(
                t.heir_enforce(t.transfer()).is_ok(),
                want,
                "seed {seed} at {now}"
            );
            transfers_allowed += want as u32;
        }
    }
    assert!(
        transfers_allowed > 10,
        "the random walk must reach claimable states"
    );
}

#[test]
fn symbol_used_by_the_policy_matches_the_token() {
    let e = Env::default();
    assert_eq!(symbol_short!("transfer"), Symbol::new(&e, "transfer"));
}
