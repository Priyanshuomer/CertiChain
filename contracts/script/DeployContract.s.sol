// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Script, console } from "forge-std/Script.sol";
import { CertificateNFT } from "../src/CertificateNFT.sol";
import { CertificateRegistry } from "../src/CertificateRegistry.sol";

contract DeployContract is Script {
    function run() external {
        console.log("Starting deployment...");

        vm.startBroadcast();

        CertificateRegistry registry = new CertificateRegistry();
        console.log("Registry deployed at:", address(registry));

        CertificateNFT nft = new CertificateNFT(address(registry));
        console.log("NFT deployed at:", address(nft));

        vm.stopBroadcast();

        console.log("Deployment completed successfully!");
    }
}