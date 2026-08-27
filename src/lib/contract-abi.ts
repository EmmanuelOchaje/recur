// RecurRegistry Contract ABI
export const RECUR_REGISTRY_ABI = [
  {
    type: "function",
    name: "createRule",
    inputs: [
      { name: "token", type: "address" },
      { name: "amountPerPeriod", type: "uint256" },
      { name: "periodSeconds", type: "uint256" },
      { name: "totalCap", type: "uint256" },
      { name: "expiresAt", type: "uint256" },
      {
        name: "splits",
        type: "tuple[]",
        components: [
          { name: "recipient", type: "address" },
          { name: "bps", type: "uint16" },
        ],
      },
    ],
    outputs: [{ name: "ruleId", type: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "execute",
    inputs: [{ name: "ruleId", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "cancel",
    inputs: [{ name: "ruleId", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "rulesOf",
    inputs: [{ name: "creator", type: "address" }],
    outputs: [{ name: "", type: "uint256[]" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getRule",
    inputs: [{ name: "ruleId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "creator", type: "address" },
          { name: "token", type: "address" },
          { name: "amountPerPeriod", type: "uint256" },
          { name: "periodSeconds", type: "uint256" },
          { name: "totalCap", type: "uint256" },
          { name: "spent", type: "uint256" },
          { name: "nextDueAt", type: "uint256" },
          { name: "expiresAt", type: "uint256" },
          { name: "active", type: "bool" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getSplits",
    inputs: [{ name: "ruleId", type: "uint256" }],
    outputs: [
      {
        type: "tuple[]",
        components: [
          { name: "recipient", type: "address" },
          { name: "bps", type: "uint16" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "event",
    name: "RuleCreated",
    inputs: [
      { name: "ruleId", type: "uint256", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "token", type: "address" },
      { name: "amountPerPeriod", type: "uint256" },
      { name: "periodSeconds", type: "uint256" },
      { name: "totalCap", type: "uint256" },
      { name: "expiresAt", type: "uint256" },
    ],
  },
  {
    type: "event",
    name: "Executed",
    inputs: [
      { name: "ruleId", type: "uint256", indexed: true },
      { name: "amount", type: "uint256" },
      { name: "spent", type: "uint256" },
      { name: "nextDueAt", type: "uint256" },
    ],
  },
  {
    type: "event",
    name: "Cancelled",
    inputs: [{ name: "ruleId", type: "uint256", indexed: true }],
  },
] as const;

export type RecurRegistry = typeof RECUR_REGISTRY_ABI;
