//! A minimal ERC20 for the tests: balances, allowances, transfer_from that spends the allowance (the vault's approve).
#[starknet::interface]
pub trait IMockToken<T> {
    fn mint(ref self: T, to: starknet::ContractAddress, amount: u256);
    fn approve(ref self: T, spender: starknet::ContractAddress, amount: u256) -> bool;
    fn allowance(self: @T, owner: starknet::ContractAddress, spender: starknet::ContractAddress) -> u256;
}

#[starknet::contract]
pub mod MockToken {
    use starknet::storage::{Map, StorageMapReadAccess, StorageMapWriteAccess};
    use starknet::{ContractAddress, get_caller_address};

    #[storage]
    struct Storage {
        balances: Map<ContractAddress, u256>,
        allowances: Map<(ContractAddress, ContractAddress), u256>,
    }

    #[abi(embed_v0)]
    impl Token of crate::contract::IERC20<ContractState> {
        fn transfer_from(ref self: ContractState, sender: ContractAddress, recipient: ContractAddress, amount: u256) -> bool {
            let spender = get_caller_address();
            let a = self.allowances.read((sender, spender));
            assert(a >= amount, 'allowance');
            let b = self.balances.read(sender);
            assert(b >= amount, 'balance');
            self.allowances.write((sender, spender), a - amount);
            self.balances.write(sender, b - amount);
            self.balances.write(recipient, self.balances.read(recipient) + amount);
            true
        }
        fn balance_of(self: @ContractState, account: ContractAddress) -> u256 {
            self.balances.read(account)
        }
    }

    #[abi(embed_v0)]
    impl Mock of super::IMockToken<ContractState> {
        fn mint(ref self: ContractState, to: ContractAddress, amount: u256) {
            self.balances.write(to, self.balances.read(to) + amount);
        }
        fn approve(ref self: ContractState, spender: ContractAddress, amount: u256) -> bool {
            self.allowances.write((get_caller_address(), spender), amount);
            true
        }
        fn allowance(self: @ContractState, owner: ContractAddress, spender: ContractAddress) -> u256 {
            self.allowances.read((owner, spender))
        }
    }
}
