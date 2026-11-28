import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const DEPLOYER_PRIVATE_KEY = process.env.PRIVATE_KEY || "";
const DEMO_SELLER_PRIVATE_KEY = process.env.DEMO_SELLER_PRIVATE_KEY || "";
const FUJI_RPC_URL =
  process.env.FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc";
const SNOWTRACE_API_KEY = process.env.SNOWTRACE_API_KEY || "snowtrace";

const fujiAccounts: string[] = [];
if (DEPLOYER_PRIVATE_KEY && DEPLOYER_PRIVATE_KEY.length >= 64) {
  fujiAccounts.push(
    DEPLOYER_PRIVATE_KEY.startsWith("0x")
      ? DEPLOYER_PRIVATE_KEY
      : `0x${DEPLOYER_PRIVATE_KEY}`
  );
}
if (DEMO_SELLER_PRIVATE_KEY && DEMO_SELLER_PRIVATE_KEY.length >= 64) {
  fujiAccounts.push(
    DEMO_SELLER_PRIVATE_KEY.startsWith("0x")
      ? DEMO_SELLER_PRIVATE_KEY
      : `0x${DEMO_SELLER_PRIVATE_KEY}`
  );
}

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      evmVersion: "cancun",
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    fuji: {
      url: FUJI_RPC_URL,
      chainId: 43113,
      accounts: fujiAccounts,
    },
  },
  etherscan: {
    apiKey: {
      avalancheFujiTestnet: SNOWTRACE_API_KEY,
    },
  },
};

export default config;
