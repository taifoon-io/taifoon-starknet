//! TaifoonSellerClaims on Starknet (coord lang/cue/seller-claims.cue, family starknet). The payees of resold sales are paid by
//! claim: once per epoch the off-box signer (coord-sign, purpose payout.root: the same secp256k1 key as on EVM) signs ONE root of
//! cumulative balances; anyone publishes it and claims `cumulative − claimed[payee]` for a payee by proof. The contract pays from
//! the vault account on its allowance (transfer_from) and holds no float.
//!
//! The bounds are the contract's own, set by the owner: one signer, a per-claim cap, a per-day cap, a pause. Roots chain as on
//! EVM: a later epoch, blocks after the last root's and before the current block, a total never lower; every accepted root stays
//! claimable. The owner cannot move money: no sweep, and no upgrade (the class has no replace_class). The only difference from the
//! EVM contract is the Root's domain: salted by the network (keccak256 of its CAIP-2 id) and this contract's address.
use starknet::secp256_trait::Signature;
use starknet::{ContractAddress, EthAddress};

#[derive(Copy, Drop, Serde, starknet::Store, PartialEq, Debug)]
pub struct Root {
    pub root: u256,
    pub epoch: u64,
    pub total: u256,
    pub from_block: u64,
    pub to_block: u64,
}

#[derive(Drop, Serde)]
pub struct Claim {
    pub payee: ContractAddress,
    pub cumulative: u256,
    pub proof: Array<u256>,
}

#[starknet::interface]
pub trait IERC20<T> {
    fn transfer_from(ref self: T, sender: ContractAddress, recipient: ContractAddress, amount: u256) -> bool;
    fn balance_of(self: @T, account: ContractAddress) -> u256;
}

#[starknet::interface]
pub trait ISellerClaims<T> {
    fn root_digest(self: @T, r: Root) -> u256;
    fn leaf_of(self: @T, payee: ContractAddress, cumulative: u256) -> u256;
    fn claimable(self: @T, epoch: u64, payee: ContractAddress, cumulative: u256, proof: Span<u256>) -> u256;
    fn publish(ref self: T, r: Root, signature: Signature);
    fn claim(ref self: T, payee: ContractAddress, cumulative: u256, proof: Span<u256>, r: Root, signature: Signature) -> u256;
    fn claim_many(ref self: T, epoch: u64, claims: Array<Claim>) -> u256;
    fn set_signer(ref self: T, signer: EthAddress);
    fn set_caps(ref self: T, per_claim_cap: u256, per_day_cap: u256);
    fn pause(ref self: T);
    fn unpause(ref self: T);
    fn transfer_ownership(ref self: T, next: ContractAddress);
    fn accept_ownership(ref self: T);
    fn owner(self: @T) -> ContractAddress;
    fn token(self: @T) -> ContractAddress;
    fn funds_from(self: @T) -> ContractAddress;
    fn signer(self: @T) -> EthAddress;
    fn caps(self: @T) -> (u256, u256);
    fn chain_hash(self: @T) -> u256;
    fn domain_separator(self: @T) -> u256;
    fn latest(self: @T) -> Root;
    fn root_of(self: @T, epoch: u64) -> u256;
    fn claimed(self: @T, payee: ContractAddress) -> u256;
    fn paused(self: @T) -> bool;
}

#[starknet::contract]
pub mod TaifoonSellerClaims {
    use core::num::traits::Zero;
    use starknet::secp256_trait::Signature;
    use starknet::storage::{
        Map, StorageMapReadAccess, StorageMapWriteAccess, StoragePointerReadAccess, StoragePointerWriteAccess,
    };
    use starknet::{ContractAddress, EthAddress, get_block_number, get_block_timestamp, get_caller_address, get_contract_address};
    use crate::claims;
    use super::{Claim, IERC20Dispatcher, IERC20DispatcherTrait, ISellerClaims, Root};

    const DAY: u64 = 86400;

    #[storage]
    struct Storage {
        owner: ContractAddress,
        pending_owner: ContractAddress,
        token: ContractAddress,
        funds_from: ContractAddress,
        signer: EthAddress,
        per_claim_cap: u256,
        per_day_cap: u256,
        chain_hash: u256,
        domain_separator: u256,
        paused: bool,
        latest: Root,
        root_of: Map<u64, u256>,
        claimed: Map<ContractAddress, u256>,
        paid_on_day: Map<u64, u256>,
    }

    #[event]
    #[derive(Drop, starknet::Event)]
    pub enum Event {
        RootPublished: RootPublished,
        Claimed: Claimed,
        SignerSet: SignerSet,
        CapsSet: CapsSet,
    }
    #[derive(Drop, starknet::Event)]
    pub struct RootPublished {
        #[key]
        pub epoch: u64,
        pub root: u256,
        pub total: u256,
        pub from_block: u64,
        pub to_block: u64,
    }
    #[derive(Drop, starknet::Event)]
    pub struct Claimed {
        #[key]
        pub payee: ContractAddress,
        #[key]
        pub epoch: u64,
        pub amount: u256,
        pub claimed_total: u256,
    }
    #[derive(Drop, starknet::Event)]
    pub struct SignerSet {
        pub signer: EthAddress,
    }
    #[derive(Drop, starknet::Event)]
    pub struct CapsSet {
        pub per_claim_cap: u256,
        pub per_day_cap: u256,
    }

    #[constructor]
    fn constructor(
        ref self: ContractState,
        owner: ContractAddress,
        token: ContractAddress,
        funds_from: ContractAddress,
        signer: EthAddress,
        per_claim_cap: u256,
        per_day_cap: u256,
        chain_hash: u256,
    ) {
        assert(!owner.is_zero() && !token.is_zero() && !funds_from.is_zero(), 'ZeroAddress');
        self.owner.write(owner);
        self.token.write(token);
        self.funds_from.write(funds_from);
        self.chain_hash.write(chain_hash);
        let me = claims::word_of(get_contract_address().into());
        self.domain_separator.write(claims::domain_separator(claims::salt(chain_hash, me)));
        self._set_signer(signer);
        self._set_caps(per_claim_cap, per_day_cap);
    }

    #[abi(embed_v0)]
    impl SellerClaims of ISellerClaims<ContractState> {
        fn root_digest(self: @ContractState, r: Root) -> u256 {
            claims::root_digest(self.domain_separator.read(), r.root, r.epoch, r.total, r.from_block, r.to_block)
        }

        fn leaf_of(self: @ContractState, payee: ContractAddress, cumulative: u256) -> u256 {
            claims::leaf(claims::word_of(payee.into()), claims::word_of(self.token.read().into()), cumulative)
        }

        /// what a claim against `epoch` would pay `payee` now (0 when nothing is owed, the proof is wrong or the day is spent)
        fn claimable(self: @ContractState, epoch: u64, payee: ContractAddress, cumulative: u256, proof: Span<u256>) -> u256 {
            let root = self.root_of.read(epoch);
            if root == 0 || !claims::verify(proof, root, self.leaf_of(payee, cumulative)) {
                return 0;
            }
            self._due(payee, cumulative)
        }

        /// accept a signed root: a later epoch, blocks after the last root's and before this block, a total never lower
        fn publish(ref self: ContractState, r: Root, signature: Signature) {
            assert(!self.paused.read(), 'Paused');
            assert(claims::signed_by(self.root_digest(r), signature, self.signer.read()), 'BadSignature');
            let last = self.latest.read();
            assert(r.epoch > last.epoch, 'StaleRoot');
            assert(r.from_block > last.to_block && r.to_block >= r.from_block && r.to_block < get_block_number(), 'BadBlocks');
            assert(r.total >= last.total, 'TotalLowered');
            self.latest.write(r);
            self.root_of.write(r.epoch, r.root);
            self.emit(RootPublished { epoch: r.epoch, root: r.root, total: r.total, from_block: r.from_block, to_block: r.to_block });
        }

        /// publish `r` when it is newer than the latest, then claim against it (the one call a payee makes)
        fn claim(
            ref self: ContractState, payee: ContractAddress, cumulative: u256, proof: Span<u256>, r: Root, signature: Signature,
        ) -> u256 {
            if r.epoch > self.latest.read().epoch {
                self.publish(r, signature);
            } else {
                assert(self.root_of.read(r.epoch) == r.root && r.root != 0, 'UnknownRoot');
            }
            self._claim(r.epoch, payee, cumulative, proof)
        }

        /// the keeper's batch against an accepted epoch; a claim that owes nothing is skipped, a wrong proof reverts the batch
        fn claim_many(ref self: ContractState, epoch: u64, claims: Array<Claim>) -> u256 {
            let mut paid: u256 = 0;
            for c in claims {
                if self._due(c.payee, c.cumulative) == 0 {
                    continue;
                }
                paid += self._claim(epoch, c.payee, c.cumulative, c.proof.span());
            }
            paid
        }

        fn set_signer(ref self: ContractState, signer: EthAddress) {
            self._only_owner();
            self._set_signer(signer);
        }

        fn set_caps(ref self: ContractState, per_claim_cap: u256, per_day_cap: u256) {
            self._only_owner();
            self._set_caps(per_claim_cap, per_day_cap);
        }

        fn pause(ref self: ContractState) {
            self._only_owner();
            self.paused.write(true);
        }

        fn unpause(ref self: ContractState) {
            self._only_owner();
            self.paused.write(false);
        }

        fn transfer_ownership(ref self: ContractState, next: ContractAddress) {
            self._only_owner();
            self.pending_owner.write(next);
        }

        fn accept_ownership(ref self: ContractState) {
            let next = self.pending_owner.read();
            assert(get_caller_address() == next && !next.is_zero(), 'NotPendingOwner');
            self.owner.write(next);
            self.pending_owner.write(Zero::zero());
        }

        fn owner(self: @ContractState) -> ContractAddress {
            self.owner.read()
        }
        fn token(self: @ContractState) -> ContractAddress {
            self.token.read()
        }
        fn funds_from(self: @ContractState) -> ContractAddress {
            self.funds_from.read()
        }
        fn signer(self: @ContractState) -> EthAddress {
            self.signer.read()
        }
        fn caps(self: @ContractState) -> (u256, u256) {
            (self.per_claim_cap.read(), self.per_day_cap.read())
        }
        fn chain_hash(self: @ContractState) -> u256 {
            self.chain_hash.read()
        }
        fn domain_separator(self: @ContractState) -> u256 {
            self.domain_separator.read()
        }
        fn latest(self: @ContractState) -> Root {
            self.latest.read()
        }
        fn root_of(self: @ContractState, epoch: u64) -> u256 {
            self.root_of.read(epoch)
        }
        fn claimed(self: @ContractState, payee: ContractAddress) -> u256 {
            self.claimed.read(payee)
        }
        fn paused(self: @ContractState) -> bool {
            self.paused.read()
        }
    }

    #[generate_trait]
    impl Internal of InternalTrait {
        fn _claim(ref self: ContractState, epoch: u64, payee: ContractAddress, cumulative: u256, proof: Span<u256>) -> u256 {
            assert(!self.paused.read(), 'Paused');
            let root = self.root_of.read(epoch);
            assert(root != 0, 'UnknownRoot');
            assert(claims::verify(proof, root, self.leaf_of(payee, cumulative)), 'BadProof');
            let done = self.claimed.read(payee);
            assert(cumulative > done, 'NothingOwed');
            let amount = self._due(payee, cumulative);
            assert(amount > 0, 'DayCapReached');
            let day = get_block_timestamp() / DAY;
            self.paid_on_day.write(day, self.paid_on_day.read(day) + amount);
            let total = done + amount;
            self.claimed.write(payee, total);
            let ok = IERC20Dispatcher { contract_address: self.token.read() }
                .transfer_from(self.funds_from.read(), payee, amount);
            assert(ok, 'TransferFailed');
            self.emit(Claimed { payee, epoch, amount, claimed_total: total });
            amount
        }

        fn _due(self: @ContractState, payee: ContractAddress, cumulative: u256) -> u256 {
            claims::due(
                cumulative,
                self.claimed.read(payee),
                self.per_claim_cap.read(),
                self.per_day_cap.read(),
                self.paid_on_day.read(get_block_timestamp() / DAY),
            )
        }

        fn _only_owner(self: @ContractState) {
            assert(get_caller_address() == self.owner.read(), 'NotOwner');
        }

        fn _set_signer(ref self: ContractState, signer: EthAddress) {
            assert(!signer.is_zero(), 'ZeroAddress');
            self.signer.write(signer);
            self.emit(SignerSet { signer });
        }

        fn _set_caps(ref self: ContractState, per_claim_cap: u256, per_day_cap: u256) {
            assert(per_claim_cap > 0 && per_day_cap >= per_claim_cap, 'BadCaps');
            self.per_claim_cap.write(per_claim_cap);
            self.per_day_cap.write(per_day_cap);
            self.emit(CapsSet { per_claim_cap, per_day_cap });
        }
    }
}
