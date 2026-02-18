import {
  address,
  AccountRole,
  type TransactionSigner,
  type Instruction,
} from "@solana/kit";
import { sha256 } from "@noble/hashes/sha2";
import nacl from "tweetnacl";
import { randomBytes } from "crypto";

const PROGRAM_ID = address("7wePxpHdrwL4M99f4UACiqNVcgZSLtkFfUn74UJHQJgC");

// Anchor discriminator for "verify_risk_signature"
const VERIFY_RISK_DISCRIMINATOR = sha256(
  new TextEncoder().encode("global:verify_risk_signature")
).slice(0, 8);

export interface RiskScreenResult {
  score: number;
  level: string;
  reasoning: string;
  riskCallId: string;
}

export async function screenRecipient(
  userAddress: string,
  apiKey: string,
  network: string = "solana"
): Promise<RiskScreenResult> {
  const params = new URLSearchParams({ address: userAddress, network });
  const response = await fetch(
    `https://api.range.org/v1/risk/address?${params}`,
    { headers: { Authorization: `Bearer ${apiKey}` } }
  );

  if (!response.ok) {
    throw new Error(`Range API error: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as {
    riskScore: number;
    riskLevel: string;
    reasoning: string;
    // risk_id: string;
  };

  // Unique identifier for this risk screening call. Ties the on-chain signed message
  // back to a specific API request for compliance tracking and auditability.
  // Soon the Range API will return this. Users can index/store these
  // or generate their own to track what address was screened, when, and the result.
  const riskCallId = randomBytes(16).toString("hex");

  return {
    score: data.riskScore,
    level: data.riskLevel,
    reasoning: data.reasoning,
    riskCallId,
  };
}

export function createSignedMessage(
  timestamp: number,
  userAddress: string,
  riskCallId: string,
  backendSecretKey: Uint8Array
): { signature: Uint8Array; message: Uint8Array } {
  const messageStr = `${timestamp}_${userAddress}_${riskCallId}`;
  const message = new TextEncoder().encode(messageStr);
  const signature = nacl.sign.detached(message, backendSecretKey);

  return {
    signature: new Uint8Array(signature),
    message: new Uint8Array(message),
  };
}

function u32LE(value: number): Uint8Array {
  return new Uint8Array([
    value & 0xff,
    (value >> 8) & 0xff,
    (value >> 16) & 0xff,
    (value >> 24) & 0xff,
  ]);
}

export function buildVerifyRiskInstruction(
  userSigner: TransactionSigner,
  signature: Uint8Array,
  message: Uint8Array
): Instruction {
  const data = new Uint8Array(8 + 4 + signature.length + 4 + message.length);
  let offset = 0;

  // Anchor 8-byte instruction discriminator (sha256("global:verify_risk_signature")[0..8])
  data.set(VERIFY_RISK_DISCRIMINATOR, offset);
  offset += 8;
  // Borsh Vec<u8> length prefix for args.signature (u32 little-endian)
  data.set(u32LE(signature.length), offset);
  offset += 4;
  // args.signature raw bytes (64 bytes ed25519 detached signature)
  data.set(signature, offset);
  offset += signature.length;
  // Borsh Vec<u8> length prefix for args.message (u32 little-endian)
  data.set(u32LE(message.length), offset);
  offset += 4;
  // args.message raw bytes ("{timestamp}_{pubkey}_{riskCallId}" encoded as UTF-8)
  data.set(message, offset);

  return {
    programAddress: PROGRAM_ID,
    accounts: [
      {
        address: userSigner.address,
        role: AccountRole.WRITABLE_SIGNER,
      },
    ],
    data,
  };
}
