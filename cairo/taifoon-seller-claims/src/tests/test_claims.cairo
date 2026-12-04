//! The contract end to end under cairo-test: publish, claim within the caps, the roots chain, claim_many, the owner's bounds, and
//! every refusal by its name. The tree here is built over the deployed mock token (the vectors test proves the hashing byte for byte).
use core::num::traits::Bounded;
use starknet::secp256_trait::Signature;
use starknet::syscalls::deploy_syscall;
use starknet::testing::{set_block_number, set_block_timestamp, set_contract_address};
use starknet::{ContractAddress, EthAddress};
use crate::claims;
use crate::contract::{
    Claim, IERC20Dispatcher, IERC20DispatcherTrait, ISellerClaimsDispatcher, ISellerClaimsDispatcherTrait,
    ISellerClaimsSafeDispatcher, ISellerClaimsSafeDispatcherTrait, Root, TaifoonSellerClaims,
};
use super::mock_token::{IMockTokenDispatcher, IMockTokenDispatcherTrait, MockToken};
use super::signer;

const KEY: u256 = 0xa11ce0000000000000000000000000000000000000000000000000000000007;
const PER_CLAIM: u256 = 5_000_000;
const PER_DAY: u256 = 9_000_000;
const SN_MAIN_HASH: u256 = 0x93327223383104656c188f1232918cce687405315e8cc04b80fda9dcbce351fd;

fn addr(x: felt252) -> ContractAddress {
    x.try_into().unwrap()
}
fn owner() -> ContractAddress {
    addr(0x0ab1e0)
}
fn vault() -> ContractAddress {
    addr(0x7a017)
}
fn alice() -> ContractAddress {
    addr(0x0a11ce5e11e2)
}
fn bob() -> ContractAddress {
    addr(0x0b0b5e11e2)
}

#[derive(Drop, Copy)]
struct Env {
    c: ISellerClaimsDispatcher,
    safe: ISellerClaimsSafeDispatcher,
    token: IERC20Dispatcher,
    mock: IMockTokenDispatcher,
}

fn setup() -> Env {
    set_block_number(1000);
    set_block_timestamp(1_800_000_000);
    let (token_addr, _) = deploy_syscall(MockToken::TEST_CLASS_HASH.try_into().unwrap(), 0, array![].span(), false).unwrap();
    let signer_addr: EthAddress = signer::address_of(KEY);
    let mut calldata: Array<felt252> = array![];
    owner().serialize(ref calldata);
    token_addr.serialize(ref calldata);
    vault().serialize(ref calldata);
    signer_addr.serialize(ref calldata);
    PER_CLAIM.serialize(ref calldata);
    PER_DAY.serialize(ref calldata);
    SN_MAIN_HASH.serialize(ref calldata);
    let (a, _) = deploy_syscall(TaifoonSellerClaims::TEST_CLASS_HASH.try_into().unwrap(), 1, calldata.span(), false).unwrap();
    let mock = IMockTokenDispatcher { contract_address: token_addr };
    mock.mint(vault(), 50_000_000);
    set_contract_address(vault());
    mock.approve(a, Bounded::<u256>::MAX);
    set_contract_address(addr(0xca11e2));
    Env {
        c: ISellerClaimsDispatcher { contract_address: a },
        safe: ISellerClaimsSafeDispatcher { contract_address: a },
        token: IERC20Dispatcher { contract_address: token_addr },
        mock,
    }
}

fn leaf(e: Env, payee: ContractAddress, cumulative: u256) -> u256 {
    claims::leaf(claims::word_of(payee.into()), claims::word_of(e.token.contract_address.into()), cumulative)
}
/// the root of two leaves (sorted pair) and each one's proof
fn tree2(a: u256, b: u256) -> u256 {
    if a <= b {
        claims::keccak_words(array![a, b].span())
    } else {
        claims::keccak_words(array![b, a].span())
    }
}
fn signed(e: Env, r: Root, k: u256) -> Signature {
    signer::sign(e.c.root_digest(r), KEY, k)
}
fn first_err(r: Result<u256, Array<felt252>>) -> felt252 {
    match r {
        Result::Ok(_) => 'no error',
        Result::Err(x) => *x.at(0),
    }
}
fn first_err_unit(r: Result<(), Array<felt252>>) -> felt252 {
    match r {
        Result::Ok(_) => 'no error',
        Result::Err(x) => *x.at(0),
    }
}

#[test]
#[feature("safe_dispatcher")]
fn the_domain_is_salted_by_the_network_and_this_address() {
    let e = setup();
    let me: felt252 = e.c.contract_address.into();
    assert_eq!(e.c.domain_separator(), claims::domain_separator(claims::salt(SN_MAIN_HASH, me.into())));
    assert_eq!(e.c.chain_hash(), SN_MAIN_HASH);
    assert_eq!(e.c.caps(), (PER_CLAIM, PER_DAY));
}

#[test]
#[feature("safe_dispatcher")]
fn a_claim_publishes_the_root_and_pays_within_the_caps() {
    let e = setup();
    let (la, lb) = (leaf(e, alice(), 8_000_000), leaf(e, bob(), 2_500_000));
    let r = Root { root: tree2(la, lb), epoch: 1, total: 10_500_000, from_block: 1, to_block: 900 };
    let sig = signed(e, r, 0x1111);
    assert_eq!(e.c.claim(alice(), 8_000_000, array![lb].span(), r, sig), PER_CLAIM);
    assert_eq!(e.token.balance_of(alice()), PER_CLAIM);
    assert_eq!(e.c.latest(), r);
    assert_eq!(e.c.claimable(1, alice(), 8_000_000, array![lb].span()), 3_000_000);
    assert_eq!(e.c.claim(alice(), 8_000_000, array![lb].span(), r, sig), 3_000_000);
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), r, sig)), 'NothingOwed');
    // the day cap: 9,000,000 a day, 8,000,000 spent: bob gets 1,000,000 today, the rest tomorrow
    assert_eq!(e.c.claim(bob(), 2_500_000, array![la].span(), r, sig), 1_000_000);
    assert_eq!(first_err(e.safe.claim(bob(), 2_500_000, array![la].span(), r, sig)), 'DayCapReached');
    set_block_timestamp(1_800_000_000 + 86400);
    assert_eq!(e.c.claim(bob(), 2_500_000, array![la].span(), r, sig), 1_500_000);
    // epoch 2 grows alice to 8,400,000: only the difference; the old root stays claimable and pays at most what the new one would
    let la2 = leaf(e, alice(), 8_400_000);
    let r2 = Root { root: tree2(la2, lb), epoch: 2, total: 10_900_000, from_block: 901, to_block: 950 };
    assert_eq!(e.c.claim(alice(), 8_400_000, array![lb].span(), r2, signed(e, r2, 0x2222)), 400_000);
    assert_eq!(e.token.balance_of(alice()), 8_400_000);
    assert_eq!(e.c.root_of(1), r.root);
    assert_eq!(e.token.balance_of(vault()), 50_000_000 - 8_400_000 - 2_500_000);
}

#[test]
#[feature("safe_dispatcher")]
fn claim_many_skips_what_owes_nothing() {
    let e = setup();
    let (la, lb) = (leaf(e, alice(), 100), leaf(e, bob(), 200));
    let r = Root { root: tree2(la, lb), epoch: 1, total: 300, from_block: 1, to_block: 900 };
    e.c.publish(r, signed(e, r, 0x3333));
    let paid = e.c.claim_many(1, array![Claim { payee: alice(), cumulative: 100, proof: array![lb] }, Claim { payee: bob(), cumulative: 200, proof: array![la] }]);
    assert_eq!(paid, 300);
    assert_eq!(e.c.claim_many(1, array![Claim { payee: alice(), cumulative: 100, proof: array![lb] }]), 0);
}

#[test]
#[feature("safe_dispatcher")]
fn every_refusal_by_name() {
    let e = setup();
    let (la, lb) = (leaf(e, alice(), 8_000_000), leaf(e, bob(), 2_500_000));
    let r = Root { root: tree2(la, lb), epoch: 1, total: 10_500_000, from_block: 1, to_block: 900 };
    let sig = signed(e, r, 0x1111);
    // a wrong proof, a larger amount, another key, the high-s twin of a valid signature
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![la].span(), r, sig)), 'BadProof');
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_001, array![lb].span(), r, sig)), 'BadProof');
    let other = signer::sign(e.c.root_digest(r), KEY + 1, 0x1111);
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), r, other)), 'BadSignature');
    let n = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141_u256;
    let high = Signature { r: sig.r, s: n - sig.s, y_parity: !sig.y_parity };
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), r, high)), 'BadSignature');
    // blocks that reach the current block; a root signed under another network's domain
    let late = Root { root: r.root, epoch: 1, total: r.total, from_block: 1, to_block: 1000 };
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), late, signed(e, late, 0x4444))), 'BadBlocks');
    let me: felt252 = e.c.contract_address.into();
    let sepolia = claims::domain_separator(claims::salt(claims::keccak_str(@"starknet:SN_SEPOLIA"), me.into()));
    let xs = signer::sign(claims::root_digest(sepolia, r.root, r.epoch, r.total, r.from_block, r.to_block), KEY, 0x5555);
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), r, xs)), 'BadSignature');
    // the roots chain
    e.c.publish(r, sig);
    assert_eq!(first_err_unit(e.safe.publish(r, sig)), 'StaleRoot');
    let lower = Root { root: r.root, epoch: 2, total: r.total - 1, from_block: 901, to_block: 950 };
    assert_eq!(first_err_unit(e.safe.publish(lower, signed(e, lower, 0x6666))), 'TotalLowered');
    let overlap = Root { root: r.root, epoch: 2, total: r.total, from_block: 900, to_block: 950 };
    assert_eq!(first_err_unit(e.safe.publish(overlap, signed(e, overlap, 0x7777))), 'BadBlocks');
    let forged = Root { root: r.root + 1, epoch: 1, total: r.total, from_block: 1, to_block: 900 };
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), forged, sig)), 'UnknownRoot');
    // the owner's bounds
    assert_eq!(first_err_unit(e.safe.pause()), 'NotOwner');
    set_contract_address(owner());
    assert_eq!(first_err_unit(e.safe.set_caps(10, 9)), 'BadCaps');
    e.c.pause();
    set_contract_address(addr(0xca11e2));
    assert_eq!(first_err(e.safe.claim(alice(), 8_000_000, array![lb].span(), r, sig)), 'Paused');
    set_contract_address(owner());
    e.c.unpause();
    e.c.transfer_ownership(alice());
    set_contract_address(bob());
    assert_eq!(first_err_unit(e.safe.accept_ownership()), 'NotPendingOwner');
    set_contract_address(alice());
    e.c.accept_ownership();
    assert_eq!(e.c.owner(), alice());
    assert_eq!(e.c.claim(alice(), 8_000_000, array![lb].span(), r, sig), PER_CLAIM);
}
