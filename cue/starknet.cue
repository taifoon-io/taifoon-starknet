// Taifoon's Starknet rows, as the coord language holds them. The wall, the checks and the signer in src/ read these values;
// none of them types an address of its own.
package starknet

#Felt: =~"^0x[0-9a-f]{1,64}$"

network: "starknet:SN_MAIN"

// The chain under the Taifoon root: blocks are read, chained and proven on /v1/root/proof/1000007/{block}.
chain: {
	spinner_id:   1000007
	final_status: "ACCEPTED_ON_L1" // final once the block's state update is verified on Ethereum
}

// What a payment moves. USDC is priced 1:1; STRK is quoted from the Pragma oracle at call time.
tokens: {
	USDC: {address: #Felt & "0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb", decimals: 6}
	STRK: {address: #Felt & "0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d", decimals: 18
		quote: {oracle: "pragma", max_age_s: 300, min_sources: 3, shortfall_max: 0.01}
	}
}

// Who submits the buyer's signed outside execution and pays its gas (the Caller in SNIP-9).
#Facilitator: {
	scheme:    "exact" // x402 v2
	fee_payer: #Felt
	settles: [...("USDC" | "STRK")]
}

// Where the money lands: an OpenZeppelin EthAccountUpgradeable v3.0.0 account. Its address is read from the wall's terms.
payee: {
	class_hash: #Felt & "0x000b5bcc16b8b0d86c24996e22206f6071bb8d7307837a02720f0ce2fa1b3d7c"
	cairo:      "cairo/openzeppelin-v3.0.0/packages/presets/src/eth_account.cairo"
}
