//! The pure half of TaifoonSellerClaims on Starknet: the leaf, the sorted-pair proof, the Root's EIP-712 digest under the salted
//! domain, and the EVM signer check. The same bytes as TaifoonSellerClaims.sol and taifoon-agents packages/resale/core/claims.mjs
//! (protocols/ours/seller-claims/test/fixtures/claims-vectors.starknet.json; src/tests/vectors.cairo is generated from it):
//!
//!   word(a)  an account as 32 bytes: a Starknet felt big-endian (on EVM the address left-padded, abi.encode)
//!   leaf     keccak256(keccak256(word(payee) ‖ word(token) ‖ uint256 cumulative))
//!   node     keccak256(min(a, b) ‖ max(a, b))   (OpenZeppelin MerkleProof, sorted pairs)
//!   domain   EIP712Domain(string name,string version,bytes32 salt), salt = keccak256(keccak256(bytes(caip2)) ‖ contract address)
//!   digest   keccak256(0x1901 ‖ domainSeparator ‖ keccak256(ROOT_TYPEHASH ‖ root ‖ epoch ‖ total ‖ fromBlock ‖ toBlock))
use core::integer::u128_byte_reverse;
use core::keccak::{compute_keccak_byte_array, keccak_u256s_be_inputs};
use starknet::EthAddress;
use starknet::eth_signature::is_eth_signature_valid;
use starknet::secp256_trait::Signature;

/// secp256k1 n / 2: a signature with s above it is refused (OpenZeppelin ECDSA.recover)
pub const HALF_N: u256 = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

/// the corelib keccak answers little-endian; the EVM reads the digest big-endian
fn be(x: u256) -> u256 {
    u256 { low: u128_byte_reverse(x.high), high: u128_byte_reverse(x.low) }
}

/// keccak256 of 32-byte big-endian words
pub fn keccak_words(words: Span<u256>) -> u256 {
    be(keccak_u256s_be_inputs(words))
}

/// keccak256 of a string's bytes
pub fn keccak_str(s: @ByteArray) -> u256 {
    be(compute_keccak_byte_array(s))
}

pub fn word_of(a: felt252) -> u256 {
    a.into()
}

pub fn leaf(payee: u256, token: u256, cumulative: u256) -> u256 {
    let inner = keccak_words(array![payee, token, cumulative].span());
    keccak_words(array![inner].span())
}

fn pair(a: u256, b: u256) -> u256 {
    if a <= b {
        keccak_words(array![a, b].span())
    } else {
        keccak_words(array![b, a].span())
    }
}

/// MerkleProof.verify: the leaf folded with the proof in sorted pairs equals the root
pub fn verify(proof: Span<u256>, root: u256, leaf: u256) -> bool {
    let mut h = leaf;
    for p in proof {
        h = pair(h, *p);
    }
    h == root
}

pub fn root_typehash() -> u256 {
    keccak_str(@"Root(bytes32 root,uint64 epoch,uint256 total,uint64 fromBlock,uint64 toBlock)")
}

pub fn salt(chain_hash: u256, distributor: u256) -> u256 {
    keccak_words(array![chain_hash, distributor].span())
}

pub fn domain_separator(salt: u256) -> u256 {
    keccak_words(
        array![
            keccak_str(@"EIP712Domain(string name,string version,bytes32 salt)"), keccak_str(@"TaifoonSellerClaims"),
            keccak_str(@"1"), salt,
        ]
            .span(),
    )
}

pub fn root_digest(domain_separator: u256, root: u256, epoch: u64, total: u256, from_block: u64, to_block: u64) -> u256 {
    let s = keccak_words(array![root_typehash(), root, epoch.into(), total, from_block.into(), to_block.into()].span());
    let mut b: ByteArray = "";
    b.append_byte(0x19);
    b.append_byte(0x01);
    for w in array![domain_separator, s] {
        b.append_word(w.high.into(), 16);
        b.append_word(w.low.into(), 16);
    }
    keccak_str(@b)
}

/// whether `signature` over `digest` is the EVM key `signer`'s (low s only)
pub fn signed_by(digest: u256, signature: Signature, signer: EthAddress) -> bool {
    if signature.s > HALF_N {
        return false;
    }
    is_eth_signature_valid(digest, signature, signer).is_ok()
}

/// what one claim pays: min(cumulative − claimed, the per-claim cap, what is left of the day's cap) (TaifoonSellerClaims._due)
pub fn due(cumulative: u256, claimed: u256, per_claim: u256, per_day: u256, paid_today: u256) -> u256 {
    if cumulative <= claimed {
        return 0;
    }
    let mut d = cumulative - claimed;
    if d > per_claim {
        d = per_claim;
    }
    let left = if paid_today >= per_day {
        0
    } else {
        per_day - paid_today
    };
    if d > left {
        d = left;
    }
    d
}
