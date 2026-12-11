// The shape of coord-lang/starknet.json, the Starknet rows of the coord language that src/ reads. The values come only from that
// file (scripts/vendor.mjs writes it); this schema refuses a copy that lost a field or changed its form.
//   cue vet -c cue/starknet.cue coord-lang/starknet.json
#Felt: =~"^0x[0-9a-f]{1,64}$"

generated_from: string & !=""
network:        =~"^starknet:SN_[A-Z0-9_]+$"
// the number the chain is filed under in the Taifoon root
chain_id: int & >0
rpc:      =~"^https://"
// the block status that is final: the state update is verified on Ethereum
final_status: "ACCEPTED_ON_L1"
token: {
	symbol:   string & !=""
	address:  #Felt
	decimals: int & >=0 & <=18
}
// the other tokens a wall quotes beside the pay token
quote_tokens: [...{symbol: string & !="", address: #Felt}]
// the classes whose walls take a Starknet payment (the rail's doors)
door_classes: [string & !="", ...string & !=""]
facilitator: {
	id:           string & !=""
	url:          =~"^https://"
	docs:         =~"^https://"
	x402_version: 2
	scheme:       "exact"
	body:         "standard"
}
