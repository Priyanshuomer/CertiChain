// SPDX-License-Identifier: MIT

/**
  *  CertificateNFT.sol  ·  Soulbound (non-transferable) ERC-721
  *  Stores: tokenId → orgAddress, tokenId → studentAddress, URI
  *  Supports: revocation, expiry, bulk-mint, registry auth
 */
 

pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/// @notice Minimal interface to the CertificateRegistry contract
interface ICertificateRegistry {
    function isApprovedOrg(address wallet) external view returns (bool);
    function getOrgId(address wallet) external view returns (string memory);
}


/**
 * @title  CertificateNFT
 * @notice Soulbound NFT contract for on-chain certificate issuance.
 *         Tokens are permanently bound to the student's wallet —
 *         transfers are blocked at the ERC-721 level.
 *
 * Storage layout (all on-chain, minimal):
 *   tokenId  →  orgAddress      (who issued it)
 *   tokenId  →  studentAddress  (who holds it)
 *   tokenId  →  tokenURI        (IPFS CID with full metadata)
 *   tokenId  →  isRevoked       (validity flag)
 *   tokenId  →  expiryTimestamp (0 = no expiry)
 *
 * Lookup indexes:
 *   studentAddress  →  tokenId[]   (all certs of a student)
 *   orgAddress      →  tokenId[]   (all certs issued by an org)
 */
contract CertificateNFT is ERC721URIStorage, Ownable {

    using ECDSA for bytes32;
    using MessageHashUtils for bytes32;

    /** State */
    ICertificateRegistry public registry;
    uint256 private _nextTokenId;

    /**  Core mappings  */

    /// @dev tokenId → issuing organisation wallet
    mapping(uint256 => address) public tokenToOrg;

    /// @dev tokenId → student (holder) wallet
    mapping(uint256 => address) public tokenToStudent;

    /// @dev tokenId → revocation flag (true = revoked / invalid)
    mapping(uint256 => bool) public isRevoked;

    /// @dev tokenId → unix expiry timestamp (0 means no expiry)
    mapping(uint256 => uint256) public expiryOf;

    /***  Lookup indexes  */

    /// @dev studentAddress → list of all tokenIds they hold
    mapping(address => uint256[]) private _studentTokens;

    /// @dev orgAddress → list of all tokenIds they have minted
    mapping(address => uint256[]) private _orgTokens;

    /// @dev nonce tracking for bulk-mint signatures (replay protection)
    mapping(bytes32 => bool) private _usedSignatures;

    /**  Events */

    event CertificateMinted(
        uint256 indexed tokenId,
        address indexed orgAddress,
        address indexed studentAddress,
        string  tokenURI,
        uint256 expiryTimestamp
    );

    event CertificateRevoked(
        uint256 indexed tokenId,
        address indexed revokedBy
    );

    event CertificateReinstated(
        uint256 indexed tokenId,
        address indexed reinstatedBy
    );

    event RegistryUpdated(address newRegistry);


    /** Custom Errors */

    error NotApprovedOrg();
    error SoulboundTransferBlocked();
    error TokenDoesNotExist();
    error AlreadyRevoked();
    error NotRevoked();
    error InvalidSignature();
    error SignatureAlreadyUsed();
    error ArrayLengthMismatch();
    error ZeroAddress();

    
    /***  Constructor */

    /**
     * @param registryAddress  Deployed CertificateRegistry contract address
     */
    constructor(address registryAddress)
        ERC721("CertificateNFT", "CERTFI")
        Ownable(msg.sender)
    {
        if (registryAddress == address(0)) revert ZeroAddress();
        registry = ICertificateRegistry(registryAddress);
    }

  
   /** SECTION 1 — SOULBOUND: Block all transfers */

    /**
     * @dev Override ERC-721 transfer hooks.
     *      Minting (from == address(0)) is the only allowed "transfer".
     *      Any other movement reverts with SoulboundTransferBlocked.
     */
    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0)) revert SoulboundTransferBlocked();
        return super._update(to, tokenId, auth);
    }



    /**  ECTION 2 — MINTING  */

    /**
     * @notice Mint a single soulbound certificate NFT.
     * @param  studentAddress    Recipient student wallet
     * @param  uri               IPFS URI (e.g. ipfs://Qm...)
     * @param  expiryTimestamp   Unix timestamp; pass 0 for no expiry
     * @return tokenId           The newly minted token ID
     *
     * Requirements:
     *   - msg.sender must be an approved org in CertificateRegistry
     *   - studentAddress must not be the zero address
     */
    function mintCertificate(
        address studentAddress,
        string calldata uri,
        uint256 expiryTimestamp
    ) external returns (uint256 tokenId) {
        if (!registry.isApprovedOrg(msg.sender)) revert NotApprovedOrg();
        if (studentAddress == address(0))         revert ZeroAddress();

        tokenId = _nextTokenId++;

        // Populate core mappings
        tokenToOrg[tokenId]     = msg.sender;
        tokenToStudent[tokenId] = studentAddress;
        expiryOf[tokenId]       = expiryTimestamp;

        // Populate lookup indexes
        _studentTokens[studentAddress].push(tokenId);
        _orgTokens[msg.sender].push(tokenId);

        // Mint + set URI (OpenZeppelin ERC721URIStorage)
        _safeMint(studentAddress, tokenId);
        _setTokenURI(tokenId, uri);

        emit CertificateMinted(tokenId, msg.sender, studentAddress, uri, expiryTimestamp);
    }

    /**
     * @notice Mint multiple certificates in one transaction.
     *         Accepts a pre-signed payload to allow an approved org to
     *         authorise a relayer for gas-efficient bulk issuance.
     * @param  students    Array of student wallet addresses
     * @param  uris        Matching array of IPFS URIs
     * @param  expiries    Matching array of expiry timestamps (0 = none)
     *
     * Requirements:
     *   - msg.sender must be an approved org
     *   - All arrays must be the same length
     */
    function bulkMintCertificates(
        address[] calldata students,
        string[]  calldata uris,
        uint256[] calldata expiries
    ) external {
        if (!registry.isApprovedOrg(msg.sender)) revert NotApprovedOrg();
        if (
            students.length != uris.length ||
            students.length != expiries.length
        ) revert ArrayLengthMismatch();

        uint256 len = students.length;
        for (uint256 i = 0; i < len; ) {
            address student = students[i];
            if (student == address(0)) revert ZeroAddress();

            uint256 tokenId = _nextTokenId++;
            tokenToOrg[tokenId]     = msg.sender;
            tokenToStudent[tokenId] = student;
            expiryOf[tokenId]       = expiries[i];

            _studentTokens[student].push(tokenId);
            _orgTokens[msg.sender].push(tokenId);

            _safeMint(student, tokenId);
            _setTokenURI(tokenId, uris[i]);

            emit CertificateMinted(tokenId, msg.sender, student, uris[i], expiries[i]);

            unchecked { ++i; }
        }
    }

    /**
     * @notice Signature-based mint — org signs off-chain, relayer submits.
     *         Useful for gasless flows where the org doesn't pay gas directly.
     * @param  student    Student wallet address
     * @param  uri        IPFS URI
     * @param  expiry     Expiry timestamp (0 = none)
     * @param  nonce      Unique nonce chosen by org (prevents replay)
     * @param  signature  ECDSA signature by the org wallet
     */
    function mintWithSignature(
        address student,
        string  calldata uri,
        uint256 expiry,
        bytes32 nonce,
        bytes   calldata signature
    ) external {
        if (student == address(0)) revert ZeroAddress();
        if (_usedSignatures[nonce]) revert SignatureAlreadyUsed();

        // Reconstruct the signed message
        bytes32 msgHash = keccak256(
            abi.encodePacked(student, uri, expiry, nonce, address(this))
        ).toEthSignedMessageHash();

        address signer = msgHash.recover(signature);

        if (!registry.isApprovedOrg(signer)) revert InvalidSignature();

        _usedSignatures[nonce] = true;

        uint256 tokenId = _nextTokenId++;
        tokenToOrg[tokenId]     = signer;
        tokenToStudent[tokenId] = student;
        expiryOf[tokenId]       = expiry;

        _studentTokens[student].push(tokenId);
        _orgTokens[signer].push(tokenId);

        _safeMint(student, tokenId);
        _setTokenURI(tokenId, uri);

        emit CertificateMinted(tokenId, signer, student, uri, expiry);
    }

   
   /**  SECTION 3 — REVOCATION  */

    /**
     * @notice Revoke a certificate (sets validity flag, metadata unchanged).
     *         Can be called by the issuing org OR the contract owner (admin).
     * @param  tokenId  Token to revoke
     */
    function revokeCertificate(uint256 tokenId) external {
        if (!_exists(tokenId))           revert TokenDoesNotExist();
        if (isRevoked[tokenId])           revert AlreadyRevoked();
        if (
            msg.sender != tokenToOrg[tokenId] &&
            msg.sender != owner()
        ) revert NotApprovedOrg();

        isRevoked[tokenId] = true;
        emit CertificateRevoked(tokenId, msg.sender);
    }

    /**
     * @notice Reinstate a previously revoked certificate.
     *         Only the contract owner (admin) can reinstate.
     */
    function reinstateCertificate(uint256 tokenId) external onlyOwner {
        if (!_exists(tokenId))  revert TokenDoesNotExist();
        if (!isRevoked[tokenId]) revert NotRevoked();

        isRevoked[tokenId] = false;
        emit CertificateReinstated(tokenId, msg.sender);
    }

    /*** SECTION 4 — LOOKUP / VIEW FUNCTIONS */

    /**
     * @notice Get all token IDs ever minted to a student wallet.
     * @param  student  The student's wallet address
     * @return          Array of tokenIds (includes revoked/expired)
     */
    function getStudentCertificates(address student)
        external view
        returns (uint256[] memory)
    {
        return _studentTokens[student];
    }

    /**
     * @notice Get all token IDs ever minted BY an organisation.
     * @param  org  The organisation's wallet address
     * @return      Array of tokenIds
     */
    function getOrgMintedCertificates(address org)
        external view
        returns (uint256[] memory)
    {
        return _orgTokens[org];
    }

    /**
     * @notice Resolve full on-chain details for a given tokenId.
     * @return orgAddress      Issuing org wallet
     * @return studentAddress  Student (holder) wallet
     * @return uri             IPFS metadata URI
     * @return revoked         Whether the certificate has been revoked
     * @return expiry          Expiry timestamp (0 = no expiry)
     * @return valid           Convenience flag: minted & not revoked & not expired
     */
    function getCertificateDetails(uint256 tokenId)
        external view
        returns (
            address orgAddress,
            address studentAddress,
            string  memory uri,
            bool    revoked,
            uint256 expiry,
            bool    valid
        )
    {
        if (!_exists(tokenId)) revert TokenDoesNotExist();

        orgAddress     = tokenToOrg[tokenId];
        studentAddress = tokenToStudent[tokenId];
        uri            = tokenURI(tokenId);
        revoked        = isRevoked[tokenId];
        expiry         = expiryOf[tokenId];

        bool notExpired = (expiry == 0 || block.timestamp <= expiry);
        valid = !revoked && notExpired;
    }

    /**
     * @notice Resolve the issuing org wallet from a tokenId.
     */
    function getIssuer(uint256 tokenId) external view returns (address) {
        if (!_exists(tokenId)) revert TokenDoesNotExist();
        return tokenToOrg[tokenId];
    }

    /**
     * @notice Resolve the student (holder) wallet from a tokenId.
     */
    function getHolder(uint256 tokenId) external view returns (address) {
        if (!_exists(tokenId)) revert TokenDoesNotExist();
        return tokenToStudent[tokenId];
    }

    /**
     * @notice Quick validity check — used by the verification UI.
     * @return true if token exists, is not revoked, and is not expired
     */
    function isValid(uint256 tokenId) external view returns (bool) {
        if (!_exists(tokenId)) return false;
        bool notExpired = (expiryOf[tokenId] == 0 || block.timestamp <= expiryOf[tokenId]);
        return !isRevoked[tokenId] && notExpired;
    }

    /**
     * @notice Returns total number of certificates minted (global counter).
     */
    function totalMinted() external view returns (uint256) {
        return _nextTokenId;
    }


    /*** SECTION 5 — ADMIN */

    /**
     * @notice Update the registry contract address (owner only).
     */
    function setRegistry(address newRegistry) external onlyOwner {
        if (newRegistry == address(0)) revert ZeroAddress();
        registry = ICertificateRegistry(newRegistry);
        emit RegistryUpdated(newRegistry);
    }

    /*** Internal helpers */

    /// @dev Checks whether a tokenId has been minted (owner != address(0))
    function _exists(uint256 tokenId) internal view returns (bool) {
        return _ownerOf(tokenId) != address(0);
    }
}