import { http, createConfig, injected } from "wagmi";
import {
  defineChain,
  createWalletClient,
  createPublicClient,
  type Chain,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const UPSTREAM_FUJI_RPC =
  process.env.NEXT_PUBLIC_FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc";
const FUJI_RPC = typeof window !== "undefined" ? "/api/fuji-rpc" : UPSTREAM_FUJI_RPC;
const LOCAL_HARDHAT_RPC = "http://127.0.0.1:8545";

export const customAvalancheFuji = defineChain({
  id: 43113,
  name: "Avalanche Fuji",
  nativeCurrency: {
    decimals: 18,
    name: "Avalanche Fuji",
    symbol: "AVAX",
  },
  rpcUrls: {
    default: { http: [UPSTREAM_FUJI_RPC] },
    public: { http: [UPSTREAM_FUJI_RPC] },
  },
  blockExplorers: {
    default: {
      name: "Snowtrace Testnet",
      url: "https://testnet.snowtrace.io",
    },
  },
  testnet: true,
});

export const localHardhatChain = defineChain({
  id: 31337,
  name: "Hardhat Local",
  nativeCurrency: {
    decimals: 18,
    name: "Ether",
    symbol: "ETH",
  },
  rpcUrls: {
    default: { http: [LOCAL_HARDHAT_RPC] },
    public: { http: [LOCAL_HARDHAT_RPC] },
  },
  testnet: true,
});

/**
 * Zero-extension Built-in Wallet Connector supporting live Avalanche Fuji (43113) or Local Hardhat (31337).
 * Allows users/judges without MetaMask or Core Wallet installed to sign real on-chain transactions directly.
 */
function createDirectRpcConnector(params: {
  id: string;
  name: string;
  privateKey: `0x${string}`;
  chain: Chain;
  rpcUrl: string;
}) {
  const account = privateKeyToAccount(params.privateKey);
  let publicClient: ReturnType<typeof createPublicClient> | null = null;
  let walletClient: ReturnType<typeof createWalletClient> | null = null;
  function getClients() {
    if (!publicClient) {
      publicClient = createPublicClient({
        chain: params.chain,
        transport: http(params.rpcUrl),
      });
    }
    if (!walletClient) {
      walletClient = createWalletClient({
        account,
        chain: params.chain,
        transport: http(params.rpcUrl),
      });
    }
    return { publicClient, walletClient };
  }

  let isSandboxAuthorized = false;

  const eip1193Provider = {
    on: () => {},
    removeListener: () => {},
    async request({ method, params: reqParams }: { method: string; params?: unknown }) {
      if (method === "eth_accounts") {
        return isSandboxAuthorized ? [account.address] : [];
      }
      if (method === "eth_requestAccounts") {
        isSandboxAuthorized = true;
        return [account.address];
      }
      if (method === "wallet_revokePermissions") {
        isSandboxAuthorized = false;
        return null;
      }
      if (method === "eth_chainId") {
        return `0x${params.chain.id.toString(16)}`;
      }
      if (method === "wallet_switchEthereumChain") {
        return null;
      }
      if (method === "eth_sendTransaction") {
        const { walletClient: wc } = getClients();
        const txList = reqParams as Array<{
          to?: `0x${string}`;
          data?: `0x${string}`;
          value?: `0x${string}`;
        }>;
        const tx = txList[0];
        return await wc.sendTransaction({
          account,
          chain: params.chain,
          to: tx.to,
          data: tx.data,
          value: tx.value ? BigInt(tx.value) : undefined,
        });
      }
      if (method === "personal_sign" || method === "eth_sign") {
        const { walletClient: wc } = getClients();
        const [msg] = reqParams as [`0x${string}`];
        return await wc.signMessage({
          account,
          message: { raw: msg },
        });
      }
      const { publicClient: pc } = getClients();
      return await pc.request({
        method: method as never,
        params: reqParams as never,
      });
    },
  };

  return injected({
    target() {
      return {
        id: params.id,
        name: params.name,
        provider: eip1193Provider as never,
      };
    },
  });
}

export const wagmiConfig = createConfig({
  chains: [customAvalancheFuji, localHardhatChain],
  multiInjectedProviderDiscovery: true,
  connectors: [
    createDirectRpcConnector({
      id: "fujiDirectBuyer",
      name: "Instant Avalanche Fuji Wallet (Live 43113 • No Extension Needed)",
      privateKey:
        "0xf6e5ab0dcb6fed8de940652a888e90b6070f6504d4179d08cf5c570511a5b4c4",
      chain: customAvalancheFuji,
      rpcUrl: FUJI_RPC,
    }),
    injected({
      target() {
        if (typeof window === "undefined") return undefined;
        const win = window as unknown as {
          avalanche?: unknown;
          ethereum?: { isAvalanche?: boolean };
        };
        const provider = win.avalanche || (win.ethereum?.isAvalanche ? win.ethereum : undefined);
        if (!provider) return undefined;
        return {
          id: "coreWallet",
          name: "Core Wallet (Avalanche Fuji)",
          provider: provider as never,
        };
      },
    }),
    injected({ target: "metaMask" }),
    createDirectRpcConnector({
      id: "sandboxBuyer",
      name: "Instant Local Demo Buyer Wallet (Local 31337)",
      privateKey:
        "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
      chain: localHardhatChain,
      rpcUrl: LOCAL_HARDHAT_RPC,
    }),
    createDirectRpcConnector({
      id: "sandboxRegistrar",
      name: "Instant Local Demo Seller & Registrar Wallet (Local 31337)",
      privateKey:
        "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
      chain: localHardhatChain,
      rpcUrl: LOCAL_HARDHAT_RPC,
    }),
  ],
  transports: {
    [customAvalancheFuji.id]: http(FUJI_RPC, { timeout: 12_000 }),
    [localHardhatChain.id]: http(LOCAL_HARDHAT_RPC, { timeout: 5_000 }),
  },
  ssr: true,
});

export const SNOWTRACE_TX_BASE = "https://testnet.snowtrace.io/tx";
export const SNOWTRACE_ADDRESS_BASE = "https://testnet.snowtrace.io/address";
