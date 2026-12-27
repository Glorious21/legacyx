use soroban_sdk::{contracterror, contractevent, contracttype, Address, MuxedAddress};
use stellar_accounts::smart_account::Signer;

/// Owner's choices at install. All durations are in seconds.
///
/// The heir and token are deliberately absent: they are read from the context
/// rule, so the policy and the account can never disagree about them.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanParams {
    pub attester: Option<Address>,
    pub monitor: Option<Address>,
    pub silence_period: u64,
    pub challenge_window: u64,
    pub lawyer_fallback: u64,
    pub max_monitor_extension: u64,
    /// Unix time before which the heir cannot transfer. 0 means no age lock.
    pub unlock_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plan {
    pub heir: Signer,
    pub token: Address,
    pub attester: Option<Address>,
    pub monitor: Option<Address>,
    pub silence_period: u64,
    pub challenge_window: u64,
    pub lawyer_fallback: u64,
    pub max_monitor_extension: u64,
    pub unlock_at: u64,
    pub last_check_in: u64,
    pub last_alive: u64,
    pub attested_at: Option<u64>,
    pub claim_started: Option<u64>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanStatus {
    pub plan: Plan,
    pub silence_ends_at: u64,
    pub attested: bool,
    pub can_start_claim: bool,
    /// Set once a claim has started.
    pub transfer_allowed_from: Option<u64>,
}

#[contracttype]
pub enum DataKey {
    /// (smart account, context rule id)
    Plan(Address, u32),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum PolicyError {
    NotInstalled = 1,
    AlreadyInstalled = 2,
    UnsupportedRule = 3,
    ExactlyOneHeirRequired = 4,
    InvalidDuration = 5,
    HeirCannotAttest = 6,
    HeirSignatureMissing = 10,
    OnlyTransferAllowed = 11,
    WrongToken = 12,
    WrongSource = 13,
    InvalidTransfer = 14,
    ClaimNotStarted = 20,
    ChallengeWindowOpen = 21,
    AgeLocked = 22,
    ClaimAlreadyStarted = 23,
    OwnerNotSilent = 24,
    AttestationRequired = 25,
    NoAttester = 30,
    AlreadyAttested = 31,
    OwnerJustActive = 32,
    NoMonitor = 40,
    MonitorCapReached = 41,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanInstalled {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub token: Address,
    pub params: PlanParams,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanRemoved {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CheckedIn {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub claim_cancelled: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AttesterChanged {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub attester: Option<Address>,
    pub claim_cancelled: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Attested {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub attester: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ClaimStarted {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub transfer_from: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ActivityRecorded {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub last_alive: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HeirTransfer {
    #[topic]
    pub smart_account: Address,
    pub rule_id: u32,
    pub to: MuxedAddress,
    pub amount: i128,
}
