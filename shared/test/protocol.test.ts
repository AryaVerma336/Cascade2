import { hashTypedData, type Address } from "viem";
import { describe, expect, it } from "vitest";
import {
  CHAIN_IDS,
  EIP712_DOMAIN_NAME,
  EIP712_DOMAIN_VERSION,
  EventType,
  Severity,
  State,
  attestationTypedData,
  enumName,
  executedTriggerKey,
  explorerAddressUrl,
  explorerTxUrl,
  getDeployment,
  getSeed,
  hasDeployment,
  hashAttestation,
  oracleDomain,
  oracleDomainSeparator,
  upstreamTriggerKey,
  type EventAttestation,
} from "../src";

const ORACLE: Address = "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0";
const attestation: EventAttestation = {
  projectId: 1n,
  eventType: EventType.CRITICAL_RELEASE,
  severity: Severity.CRITICAL,
  version: "v2.0.0-critical",
  evidenceURI: "https://github.com/cascade-demo/library-a/releases/tag/v2.0.0-critical",
  sourceId: "0x1111111111111111111111111111111111111111111111111111111111111111",
  timestamp: 1_700_000_000n,
};

describe("EIP-712 attestation helpers", () => {
  it("bind the domain to the chain and the oracle contract", () => {
    expect(oracleDomain(31337, ORACLE)).toEqual({
      name: EIP712_DOMAIN_NAME,
      version: EIP712_DOMAIN_VERSION,
      chainId: 31337,
      verifyingContract: ORACLE,
    });
  });

  it("hash the same typed data viem signs", () => {
    expect(hashAttestation(31337, ORACLE, attestation)).toBe(hashTypedData(attestationTypedData(31337, ORACLE, attestation)));
  });

  it("give a different digest on another chain or for another field value (no cross-chain replay)", () => {
    const local = hashAttestation(31337, ORACLE, attestation);
    expect(hashAttestation(11155111, ORACLE, attestation)).not.toBe(local);
    expect(hashAttestation(31337, ORACLE, { ...attestation, severity: Severity.HIGH })).not.toBe(local);
    expect(oracleDomainSeparator(31337, ORACLE)).not.toBe(oracleDomainSeparator(11155111, ORACLE));
  });
});

describe("trigger keys", () => {
  it("never collide between the two trigger kinds", () => {
    expect(executedTriggerKey(1n)).not.toBe(upstreamTriggerKey(1n, EventType.NONE));
    expect(executedTriggerKey(1n)).not.toBe(executedTriggerKey(2n));
    expect(executedTriggerKey(7n)).toBe(executedTriggerKey(7n));
  });
});

describe("enumName", () => {
  it("returns undefined for a value outside the enum", () => {
    expect(enumName(State, 42)).toBeUndefined();
  });
});

describe("explorer links", () => {
  it("point at Etherscan on Sepolia and are absent on Anvil", () => {
    expect(explorerTxUrl(CHAIN_IDS.sepolia, "0xabc")).toBe("https://sepolia.etherscan.io/tx/0xabc");
    expect(explorerAddressUrl(CHAIN_IDS.sepolia, ORACLE)).toBe(`https://sepolia.etherscan.io/address/${ORACLE}`);
    expect(explorerTxUrl(CHAIN_IDS.anvil, "0xabc")).toBeUndefined();
    expect(explorerAddressUrl(CHAIN_IDS.anvil, ORACLE)).toBeUndefined();
  });
});

describe("deployments", () => {
  it("expose the committed local deployment and seed", () => {
    expect(hasDeployment(CHAIN_IDS.anvil)).toBe(true);
    expect(getDeployment(CHAIN_IDS.anvil).chainId).toBe(CHAIN_IDS.anvil);
    expect(getSeed(CHAIN_IDS.anvil)?.libraryA).toBeGreaterThan(0);
  });

  it("explain how to deploy when a chain has no deployment", () => {
    expect(hasDeployment(1)).toBe(false);
    expect(() => getDeployment(1)).toThrow(/No Cascade deployment for chainId 1.*pnpm deploy/);
    expect(getSeed(1)).toBeUndefined();
  });
});
