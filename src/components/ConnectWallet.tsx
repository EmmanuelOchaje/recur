"use client";

import { useState } from "react";
import { Dash } from "./doc/Document";
import { IconPerson } from "./doc/icons";
import { shortAddr } from "@/lib/format";

interface ConnectWalletProps {
  onConnected?: () => void;
}

export function ConnectWallet({ onConnected }: ConnectWalletProps) {
  const [isConnected, setIsConnected] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (typeof window !== "undefined" && window.ethereum) {
        const accounts = await window.ethereum.request({
          method: "eth_requestAccounts",
        });
        if (accounts.length > 0) {
          setAddress(accounts[0]);
          setIsConnected(true);
          onConnected?.();
        }
      } else {
        setError("No wallet found in this browser.");
      }
    } catch (err) {
      console.error("Connection failed:", err);
      setError("The wallet declined the connection.");
    } finally {
      setIsLoading(false);
    }
  };

  if (isConnected && address) {
    return (
      <div className="doc">
        <div className="doc-body !py-5">
          <div className="field-label">
            <IconPerson />
            Signatory
          </div>
          <div className="field-value field-value-sm">{shortAddr(address)}</div>
          <Dash className="my-4" />
          <button
            onClick={() => {
              setIsConnected(false);
              setAddress(null);
            }}
            className="btn btn-quiet btn-inline"
          >
            Disconnect
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <button onClick={handleConnect} disabled={isLoading} className="btn">
        {isLoading ? "Waiting for the wallet…" : "Connect wallet to sign"}
      </button>
      {error && <p className="caption text-[var(--warn)]">{error}</p>}
    </div>
  );
}
