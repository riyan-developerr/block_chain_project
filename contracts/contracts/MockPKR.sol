// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title MockPKR
 * @notice Simulated Raast / State Bank of Pakistan Bank-Escrowed Rupee (`mPKR`, pegged 1:1 to PKR).
 * @dev Eliminates crypto volatility during Pakistani real estate closings.
 *
 *      PRODUCTION ARCHITECTURE NOTE:
 *      In production on a Permissioned Avalanche L1, `mPKR` minting and redemption are triggered
 *      exclusively by commercial bank escrow accounts via SBP Raast / 1LINK ISO-20022 settlement
 *      webhooks (`BANK_SETTLEMENT_ROLE`). On Avalanche Fuji Testnet, `simulateRaastDeposit` provides
 *      a 1-click faucet so judges and users can test multi-crore PKR property settlements seamlessly.
 */
contract MockPKR is ERC20, AccessControl {
    bytes32 public constant BANK_SETTLEMENT_ROLE = keccak256("BANK_SETTLEMENT_ROLE");

    /// @notice Max single simulated Raast deposit on testnet: 50 Crore PKR (500,000,000 mPKR).
    uint256 public constant MAX_SINGLE_FAUCET_DEPOSIT = 500_000_000 * 1e18;

    bool public faucetEnabled;

    error ZeroAmount();
    error FaucetDisabled();
    error ExceedsMaxDeposit(uint256 requested, uint256 maxAllowed);

    event RaastDepositSimulated(
        address indexed recipient,
        uint256 amountPKR,
        string raastReference,
        uint256 timestamp
    );
    event RaastWithdrawalInitiated(
        address indexed holder,
        uint256 amountPKR,
        string destinationIban,
        uint256 timestamp
    );
    event FaucetStatusChanged(bool enabled, address indexed admin);

    constructor(address initialAdmin, bool _faucetEnabled)
        ERC20("Malkiat Escrowed Pakistani Rupee", "mPKR")
    {
        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
        _grantRole(BANK_SETTLEMENT_ROLE, initialAdmin);
        faucetEnabled = _faucetEnabled;
    }

    function setFaucetEnabled(bool enabled) external onlyRole(DEFAULT_ADMIN_ROLE) {
        faucetEnabled = enabled;
        emit FaucetStatusChanged(enabled, msg.sender);
    }

    /**
     * @notice 1-Click Testnet Faucet simulating an instant Raast IBFT deposit into bank escrow.
     * @param amountWei Amount in 18-decimal mPKR (e.g. `50_000_000 * 1e18` for 5 Crore PKR).
     * @param raastReference Simulated Raast/IBAN transaction reference string.
     */
    function simulateRaastDeposit(uint256 amountWei, string calldata raastReference) external {
        if (!faucetEnabled && !hasRole(BANK_SETTLEMENT_ROLE, msg.sender)) {
            revert FaucetDisabled();
        }
        if (amountWei == 0) revert ZeroAmount();
        if (amountWei > MAX_SINGLE_FAUCET_DEPOSIT) {
            revert ExceedsMaxDeposit(amountWei, MAX_SINGLE_FAUCET_DEPOSIT);
        }

        _mint(msg.sender, amountWei);
        emit RaastDepositSimulated(msg.sender, amountWei, raastReference, block.timestamp);
    }

    /**
     * @notice Authorized bank escrow minting (used by settlement gateway or deployment seed script).
     */
    function bankMint(
        address to,
        uint256 amountWei,
        string calldata raastReference
    ) external onlyRole(BANK_SETTLEMENT_ROLE) {
        if (amountWei == 0) revert ZeroAmount();
        _mint(to, amountWei);
        emit RaastDepositSimulated(to, amountWei, raastReference, block.timestamp);
    }

    /**
     * @notice Simulates redeeming escrowed mPKR back to a Pakistani bank IBAN via Raast.
     */
    function simulateRaastWithdrawal(uint256 amountWei, string calldata destinationIban) external {
        if (amountWei == 0) revert ZeroAmount();
        _burn(msg.sender, amountWei);
        emit RaastWithdrawalInitiated(msg.sender, amountWei, destinationIban, block.timestamp);
    }
}
