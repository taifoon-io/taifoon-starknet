//! A test-only secp256k1 signer (never a real key): ECDSA over a prehashed digest with the corelib curve, low s, its EVM address.
use core::math::{u256_inv_mod, u256_mul_mod_n};
use starknet::EthAddress;
use starknet::eth_signature::public_key_point_to_eth_address;
use starknet::secp256_trait::{Secp256PointTrait, Secp256Trait, Signature};
use starknet::secp256k1::Secp256k1Point;

fn n() -> u256 {
    Secp256Trait::<Secp256k1Point>::get_curve_size()
}

fn add_mod(a: u256, b: u256, m: u256) -> u256 {
    let (a, b) = (a % m, b % m);
    if a >= m - b {
        a - (m - b)
    } else {
        a + b
    }
}

pub fn address_of(d: u256) -> EthAddress {
    let q = Secp256Trait::<Secp256k1Point>::get_generator_point().mul(d).unwrap();
    public_key_point_to_eth_address(q)
}

/// r ‖ s ‖ y_parity over `z` with the private scalar `d` and the nonce `k` (a test: k is fixed by the caller)
pub fn sign(z: u256, d: u256, k: u256) -> Signature {
    let m = n();
    let nz: NonZero<u256> = m.try_into().unwrap();
    let r_point = Secp256Trait::<Secp256k1Point>::get_generator_point().mul(k).unwrap();
    let (rx, ry) = r_point.get_coordinates().unwrap();
    let r = rx % m;
    let kinv: u256 = u256_inv_mod(k, nz).unwrap().into();
    let s = u256_mul_mod_n(kinv, add_mod(z, u256_mul_mod_n(r, d, nz), m), nz);
    let odd = ry % 2 == 1;
    if s > crate::claims::HALF_N {
        Signature { r, s: m - s, y_parity: !odd }
    } else {
        Signature { r, s, y_parity: odd }
    }
}
