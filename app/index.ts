import {
  pipe,
  createTransactionMessage,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  appendTransactionMessageInstruction,
  signTransactionMessageWithSigners,
  assertIsTransactionWithBlockhashLifetime,
  sendAndConfirmTransactionFactory,
  getSignatureFromTransaction,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createKeyPairSignerFromBytes,
} from "@solana/kit";
import { readFileSync } from "fs";
import { config } from "dotenv";
config({ path: "../.env" });
import {
  screenRecipient,
  createSignedMessage,
  buildVerifyRiskInstruction,
} from "./sdk";

const API_KEY = process.env.RANGE_API_KEY ?? "";

const userBytes = new Uint8Array(
  JSON.parse(readFileSync("user_keypair.json", "utf-8"))
);
const backendBytes = new Uint8Array(
  JSON.parse(readFileSync("backend_keypair.json", "utf-8"))
);

async function main() {
  const userSigner = await createKeyPairSignerFromBytes(userBytes);
  // backendBytes is the raw 64-byte secret key nacl expects (32 secret + 32 public)

  const rpc = createSolanaRpc("http://api.devnet.solana.com");
  const rpcSubscriptions = createSolanaRpcSubscriptions(
    "ws://api.devnet.solana.com"
  );

  // Step 1: Screen the user address via Range API
  const riskResult = await screenRecipient(userSigner.address, API_KEY);
  console.log("Wallet:", userSigner.address, "Risk score:", riskResult.score, "Level:", riskResult.level);

  if (riskResult.score >= 10) {
    console.log("Risk score too high, aborting.");
    return;
  }

  // Step 2: Backend signs the attestation message
  const timestamp = Math.floor(Date.now() / 1000);
  const { signature, message } = createSignedMessage(
    timestamp,
    userSigner.address,
    riskResult.riskCallId,
    backendBytes
  );

  // Step 3: Build the verify_risk_signature instruction
  const instruction = buildVerifyRiskInstruction(userSigner, signature, message);

  // Step 4: Build, sign, and send the transaction
  const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();

  const transactionMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(userSigner, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
    (m) => appendTransactionMessageInstruction(instruction, m)
  );

  const signedTransaction =
    await signTransactionMessageWithSigners(transactionMessage);

  assertIsTransactionWithBlockhashLifetime(signedTransaction);

  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });
  await sendAndConfirm(signedTransaction, { commitment: "confirmed" });

  const txSignature = getSignatureFromTransaction(signedTransaction);
  console.log("Transaction confirmed:", txSignature);
}

main().catch(console.error);
