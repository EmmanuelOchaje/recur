import { http, createConfig } from "wagmi";
import { hskTestnet } from "./chain";

// One definition of the network, shared with the direct viem clients in
// chain.ts, so wagmi and our own calls can never disagree about the chain.
export const config = createConfig({
  chains: [hskTestnet],
  transports: {
    [hskTestnet.id]: http(),
  },
});
