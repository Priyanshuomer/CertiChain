// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/CertificateRegistry.sol";
import "../src/CertificateNFT.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

contract CertificateTest is Test {
    using ECDSA for bytes32;
    using MessageHashUtils for bytes32;

    CertificateRegistry registry;
    CertificateNFT nft;

    address owner = address(1);
    address org = address(2);
    address student = address(3);
    uint256 orgPrivateKey = 0xA11CE;

    function setUp() public {
        vm.startPrank(owner);

        registry = new CertificateRegistry();
        nft = new CertificateNFT(address(registry));

        bytes32 orgCode = keccak256("ORG1");
        registry.registerOrg(org, orgCode);
        registry.approveOrg(org);

        vm.stopPrank();
    }

    // --------------------------------------------------
    // ✅ TEST 1: Org can mint
    // --------------------------------------------------
    function testMintCertificate() public {
        vm.prank(org);

        uint256 tokenId = nft.mintCertificate(student, "ipfs://test", 0);

        assertEq(nft.ownerOf(tokenId), student);
        assertEq(nft.getHolder(tokenId), student);
        assertEq(nft.getIssuer(tokenId), org);
    }

    // --------------------------------------------------
    // ❌ TEST 2: Non-org cannot mint
    // --------------------------------------------------
    function test_RevertIf_NonOrgMints() public {
        vm.prank(student);

        vm.expectRevert(CertificateNFT.NotApprovedOrg.selector);
        nft.mintCertificate(student, "ipfs://fail", 0);
    }

    // --------------------------------------------------
    // ✅ TEST 3: Bulk mint
    // --------------------------------------------------
    function testBulkMint() public {
        address[] memory students = new address[](2);
        students[0] = student;
        students[1] = address(4);

        string[] memory uris = new string[](2);
        uris[0] = "ipfs://1";
        uris[1] = "ipfs://2";

        uint256[] memory expiries = new uint256[](2);
        expiries[0] = 0;
        expiries[1] = 0;

        vm.prank(org);
        nft.bulkMintCertificates(students, uris, expiries);

        uint256[] memory certs = nft.getStudentCertificates(student);
        assertEq(certs.length, 1);
    }

    // --------------------------------------------------
    // ✅ TEST 4: Revocation
    // --------------------------------------------------
    function testRevokeCertificate() public {
        vm.prank(org);
        uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

        vm.prank(org);
        nft.revokeCertificate(tokenId);

        (, , , bool revoked, , bool valid) = nft.getCertificateDetails(tokenId);

        assertTrue(revoked);
        assertFalse(valid);
    }

    // --------------------------------------------------
    // ✅ TEST 5: Expiry
    // --------------------------------------------------
    function testExpiry() public {
        uint256 expiry = block.timestamp + 1;

        vm.prank(org);
        uint256 tokenId = nft.mintCertificate(student, "ipfs://x", expiry);

        vm.warp(block.timestamp + 2);

        bool valid = nft.isValid(tokenId);
        assertFalse(valid);
    }

    // --------------------------------------------------
    // ✅ TEST 6: Signature mint
    // --------------------------------------------------
    function testMintWithSignature() public {
        address signer = vm.addr(orgPrivateKey);

        vm.startPrank(owner);
        registry.registerOrg(signer, keccak256("ORG2"));
        registry.approveOrg(signer);
        vm.stopPrank();

        address student2 = address(5);
        string memory uri = "ipfs://sig";
        uint256 expiry = 0;
        bytes32 nonce = keccak256("nonce1");

        bytes32 hash = keccak256(
            abi.encodePacked(student2, uri, expiry, nonce, address(nft))
        ).toEthSignedMessageHash();

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(orgPrivateKey, hash);
        bytes memory signature = abi.encodePacked(r, s, v);

        nft.mintWithSignature(student2, uri, expiry, nonce, signature);

        uint256[] memory certs = nft.getStudentCertificates(student2);
        assertEq(certs.length, 1);
    }

    // --------------------------------------------------
    // ❌ TEST 7: Replay attack should fail
    // --------------------------------------------------
    function test_RevertIf_ReplaySignature() public {
        address signer = vm.addr(orgPrivateKey);

        vm.startPrank(owner);
        registry.registerOrg(signer, keccak256("ORG3"));
        registry.approveOrg(signer);
        vm.stopPrank();

        address student2 = address(6);
        string memory uri = "ipfs://sig";
        uint256 expiry = 0;
        bytes32 nonce = keccak256("nonce2");

        bytes32 hash = keccak256(
            abi.encodePacked(student2, uri, expiry, nonce, address(nft))
        ).toEthSignedMessageHash();

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(orgPrivateKey, hash);
        bytes memory signature = abi.encodePacked(r, s, v);

        nft.mintWithSignature(student2, uri, expiry, nonce, signature);

        vm.expectRevert(CertificateNFT.SignatureAlreadyUsed.selector);
        nft.mintWithSignature(student2, uri, expiry, nonce, signature);
    }

    
function test_RevertIf_TransferAttempt() public {
    vm.prank(org);
    uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

    vm.prank(student);
    vm.expectRevert(CertificateNFT.SoulboundTransferBlocked.selector);
    nft.transferFrom(student, address(4), tokenId);
}


function test_RevertIf_UnauthorizedRevoke() public {
    vm.prank(org);
    uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

    vm.prank(student);
    vm.expectRevert(CertificateNFT.NotApprovedOrg.selector);
    nft.revokeCertificate(tokenId);
}


function testAdminReinstate() public {
    vm.prank(org);
    uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

    vm.prank(org);
    nft.revokeCertificate(tokenId);

    vm.prank(owner);
    nft.reinstateCertificate(tokenId);

    bool valid = nft.isValid(tokenId);
    assertTrue(valid);
}

function test_RevertIf_DoubleRevoke() public {
    vm.prank(org);
    uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

    vm.prank(org);
    nft.revokeCertificate(tokenId);

    vm.prank(org);
    vm.expectRevert(CertificateNFT.AlreadyRevoked.selector);
    nft.revokeCertificate(tokenId);
}

function test_RevertIf_ReinstateWithoutRevoke() public {
    vm.prank(org);
    uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

    vm.prank(owner);
    vm.expectRevert(CertificateNFT.NotRevoked.selector);
    nft.reinstateCertificate(tokenId);
}

function test_RevertIf_BlockedOrgMints() public {
    vm.startPrank(owner);
    registry.blockOrg(org, "fraud");
    vm.stopPrank();

    vm.prank(org);
    vm.expectRevert(CertificateNFT.NotApprovedOrg.selector);
    nft.mintCertificate(student, "ipfs://x", 0);
}

function testMultipleCertificates() public {
    vm.startPrank(org);

    nft.mintCertificate(student, "ipfs://1", 0);
    nft.mintCertificate(student, "ipfs://2", 0);

    vm.stopPrank();

    uint256[] memory certs = nft.getStudentCertificates(student);
    assertEq(certs.length, 2);
}

function testGetCertificateDetails() public {
    vm.prank(org);
    uint256 tokenId = nft.mintCertificate(student, "ipfs://x", 0);

    (
        address issuer,
        address holder,
        string memory uri,
        bool revoked,
        uint256 expiry,
        bool valid
    ) = nft.getCertificateDetails(tokenId);

    assertEq(issuer, org);
    assertEq(holder, student);
    assertEq(uri, "ipfs://x");
    assertFalse(revoked);
    assertTrue(valid);
}

function test_RevertIf_InvalidTokenQuery() public {
    vm.expectRevert(CertificateNFT.TokenDoesNotExist.selector);
    nft.getIssuer(999);
}



function testTotalMinted() public {
    vm.startPrank(org);

    nft.mintCertificate(student, "ipfs://1", 0);
    nft.mintCertificate(student, "ipfs://2", 0);

    vm.stopPrank();

    assertEq(nft.totalMinted(), 2);
}

}


