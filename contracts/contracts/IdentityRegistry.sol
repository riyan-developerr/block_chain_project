// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title IdentityRegistry
 * @notice NADRA-Simulated Citizen KYC & FBR Active Taxpayer Status Registry for Malkiat.
 * @dev Stores privacy-preserving `keccak256(CNIC)` hashes (never plaintext CNICs) alongside
 *      NADRA verification status and FBR Section 236C/236K Filer/Non-Filer classification.
 *
 *      PRODUCTION ARCHITECTURE NOTE:
 *      In the production Permissioned Avalanche L1 deployment, `REGISTRAR_ROLE` is operated by
 *      NADRA Verisys / Provincial Land Authorities (PLRA/SBCA/CDA) and `FBR_ORACLE_ROLE` is fed
 *      by an FBR IRIS Active Taxpayer List (ATL) Teleporter/ICM or Chainlink Functions oracle.
 *      On Avalanche Fuji Testnet, `testnetSandboxOpen` allows judges and reviewers to test
 *      self-service KYC verification and live Filer/Non-Filer toggling from any wallet.
 */
contract IdentityRegistry is AccessControl {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");
    bytes32 public constant FBR_ORACLE_ROLE = keccak256("FBR_ORACLE_ROLE");

    struct CitizenRecord {
        bytes32 cnicHash;
        bool isVerified;
        bool isTaxFiler;
        uint64 registeredAt;
        uint64 updatedAt;
    }

    /// @notice Whether open reviewer sandbox actions are permitted (enabled on Fuji Testnet, disabled on mainnet L1).
    bool public testnetSandboxOpen;

    /// @notice Count of currently verified citizens.
    uint256 public totalVerifiedCitizens;

    mapping(address => CitizenRecord) private _citizens;
    mapping(bytes32 => address) public cnicToWallet;

    // ─── Custom Errors ───────────────────────────────────────────────────────────
    error ZeroAddress();
    error InvalidCnicHash();
    error UnauthorizedRegistrar();
    error UnauthorizedFbrOracle();
    error CnicAlreadyBoundToAnotherWallet(address existingWallet);
    error CitizenNotRegistered(address wallet);
    error TargetWalletAlreadyBound(address targetWallet);

    // ─── Events ──────────────────────────────────────────────────────────────────
    event CitizenRegistered(
        address indexed wallet,
        bytes32 indexed cnicHash,
        bool isVerified,
        bool isTaxFiler,
        address indexed registrar
    );
    event TaxFilerStatusUpdated(
        address indexed wallet,
        bytes32 indexed cnicHash,
        bool isTaxFiler,
        address indexed updatedBy
    );
    event VerificationStatusUpdated(
        address indexed wallet,
        bytes32 indexed cnicHash,
        bool isVerified,
        address indexed updatedBy
    );
    event CitizenWalletRecovered(
        address indexed oldWallet,
        address indexed newWallet,
        bytes32 indexed cnicHash,
        address registrar
    );
    event TestnetSandboxModeUpdated(bool enabled, address indexed admin);

    modifier onlyRegistrarOrSandbox() {
        if (
            !testnetSandboxOpen &&
            !hasRole(REGISTRAR_ROLE, msg.sender) &&
            !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
        ) {
            revert UnauthorizedRegistrar();
        }
        _;
    }

    modifier onlyFbrOrSandbox() {
        if (
            !testnetSandboxOpen &&
            !hasRole(FBR_ORACLE_ROLE, msg.sender) &&
            !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
        ) {
            revert UnauthorizedFbrOracle();
        }
        _;
    }

    constructor(address initialAdmin, bool _testnetSandboxOpen) {
        if (initialAdmin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
        _grantRole(REGISTRAR_ROLE, initialAdmin);
        _grantRole(FBR_ORACLE_ROLE, initialAdmin);
        testnetSandboxOpen = _testnetSandboxOpen;
    }

    /**
     * @notice Toggles Fuji Reviewer Sandbox mode (strictly restricted to `DEFAULT_ADMIN_ROLE`).
     */
    function setTestnetSandboxMode(bool enabled) external onlyRole(DEFAULT_ADMIN_ROLE) {
        testnetSandboxOpen = enabled;
        emit TestnetSandboxModeUpdated(enabled, msg.sender);
    }

    /**
     * @notice Registers or updates a citizen's NADRA-verified wallet and FBR Filer status.
     * @param wallet Citizen's EVM wallet address on Avalanche.
     * @param cnicHash `keccak256` hash of the normalized 13-digit CNIC (e.g., `35202-1234567-1`).
     * @param filerStatus True if listed on FBR Active Taxpayer List (ATL), false if Non-Filer.
     */
    function registerCitizen(
        address wallet,
        bytes32 cnicHash,
        bool filerStatus
    ) external onlyRegistrarOrSandbox {
        if (wallet == address(0)) revert ZeroAddress();
        if (cnicHash == bytes32(0)) revert InvalidCnicHash();

        address existingHolder = cnicToWallet[cnicHash];
        if (existingHolder != address(0) && existingHolder != wallet) {
            revert CnicAlreadyBoundToAnotherWallet(existingHolder);
        }

        CitizenRecord storage record = _citizens[wallet];
        if (record.cnicHash != bytes32(0) && record.cnicHash != cnicHash) {
            delete cnicToWallet[record.cnicHash];
        }

        if (!record.isVerified) {
            totalVerifiedCitizens += 1;
        }

        uint64 nowTs = uint64(block.timestamp);
        if (record.registeredAt == 0) {
            record.registeredAt = nowTs;
        }

        record.cnicHash = cnicHash;
        record.isVerified = true;
        record.isTaxFiler = filerStatus;
        record.updatedAt = nowTs;
        cnicToWallet[cnicHash] = wallet;

        emit CitizenRegistered(wallet, cnicHash, true, filerStatus, msg.sender);
    }

    /**
     * @notice Updates a registered citizen's FBR Active Taxpayer (Filer / Non-Filer) status.
     */
    function setTaxFilerStatus(
        address wallet,
        bool filerStatus
    ) external onlyFbrOrSandbox {
        CitizenRecord storage record = _citizens[wallet];
        if (record.cnicHash == bytes32(0)) revert CitizenNotRegistered(wallet);

        record.isTaxFiler = filerStatus;
        record.updatedAt = uint64(block.timestamp);

        emit TaxFilerStatusUpdated(wallet, record.cnicHash, filerStatus, msg.sender);
    }

    /**
     * @notice Suspends or restores NADRA KYC verification for a registered wallet.
     */
    function setVerificationStatus(
        address wallet,
        bool verified
    ) external onlyRegistrarOrSandbox {
        CitizenRecord storage record = _citizens[wallet];
        if (record.cnicHash == bytes32(0)) revert CitizenNotRegistered(wallet);

        if (record.isVerified != verified) {
            if (verified) {
                totalVerifiedCitizens += 1;
            } else {
                totalVerifiedCitizens -= 1;
            }
            record.isVerified = verified;
        }
        record.updatedAt = uint64(block.timestamp);

        emit VerificationStatusUpdated(wallet, record.cnicHash, verified, msg.sender);
    }

    /**
     * @notice Rebinds a citizen's CNIC identity to a new wallet following biometric recovery at a Land Registrar.
     */
    function rebindWalletForRecovery(
        address oldWallet,
        address newWallet
    ) external onlyRegistrarOrSandbox {
        if (oldWallet == address(0) || newWallet == address(0) || oldWallet == newWallet) {
            revert ZeroAddress();
        }
        CitizenRecord memory oldRecord = _citizens[oldWallet];
        if (oldRecord.cnicHash == bytes32(0)) revert CitizenNotRegistered(oldWallet);
        if (_citizens[newWallet].cnicHash != bytes32(0)) {
            revert TargetWalletAlreadyBound(newWallet);
        }

        if (oldRecord.isVerified) {
            // Count remains unchanged because oldWallet is deactivated and newWallet becomes verified.
        } else {
            totalVerifiedCitizens += 1;
        }

        delete _citizens[oldWallet];

        _citizens[newWallet] = CitizenRecord({
            cnicHash: oldRecord.cnicHash,
            isVerified: true,
            isTaxFiler: oldRecord.isTaxFiler,
            registeredAt: oldRecord.registeredAt,
            updatedAt: uint64(block.timestamp)
        });
        cnicToWallet[oldRecord.cnicHash] = newWallet;

        emit CitizenWalletRecovered(oldWallet, newWallet, oldRecord.cnicHash, msg.sender);
    }

    // ─── View Helpers ────────────────────────────────────────────────────────────

    function getCitizen(address wallet) external view returns (CitizenRecord memory) {
        return _citizens[wallet];
    }

    function isVerified(address wallet) external view returns (bool) {
        return _citizens[wallet].isVerified;
    }

    function isTaxFiler(address wallet) external view returns (bool) {
        return _citizens[wallet].isTaxFiler;
    }

    function getCnicHash(address wallet) external view returns (bytes32) {
        return _citizens[wallet].cnicHash;
    }

    function hashCnic(string calldata normalizedCnic) external pure returns (bytes32) {
        return keccak256(abi.encodePacked(normalizedCnic));
    }
}
