//! The pure functions against the JS vectors (claims-vectors.starknet.json) byte for byte.
use crate::claims;
use super::vectors;

#[test]
fn the_pure_functions_are_the_js_vectors_byte_for_byte() {
    assert_eq!(claims::keccak_str(@"starknet:SN_MAIN"), vectors::CAIP2_HASH);
    assert_eq!(claims::root_typehash(), vectors::TYPEHASH);
    let salt = claims::salt(vectors::CAIP2_HASH, vectors::DISTRIBUTOR);
    assert_eq!(salt, vectors::SALT);
    let ds = claims::domain_separator(salt);
    assert_eq!(ds, vectors::DOMAIN_SEPARATOR);
    for e in vectors::epochs() {
        assert_eq!(claims::root_digest(ds, e.root, e.epoch, e.total, e.from_block, e.to_block), e.digest);
        for l in e.leaves {
            let leaf = claims::leaf(claims::word_of(l.payee), vectors::TOKEN, l.cumulative);
            assert_eq!(leaf, l.leaf);
            assert!(claims::verify(l.proof.span(), e.root, leaf));
            assert!(!claims::verify(l.proof.span(), e.root, claims::leaf(claims::word_of(l.payee), vectors::TOKEN, l.cumulative + 1)));
        }
    }
    assert_eq!(claims::due(10, 3, 5, 100, 0), 5);
    assert_eq!(claims::due(10, 3, 5, 100, 98), 2);
    assert_eq!(claims::due(10, 10, 5, 100, 0), 0);
}
