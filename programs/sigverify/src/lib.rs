use crate::{
    error::CustomErrorCode,
    helpers::{ExtractedMessage, ScoreVerifier},
};
use anchor_lang::prelude::*;
pub mod constants;
pub mod error;
pub mod helpers;

declare_id!("7wePxpHdrwL4M99f4UACiqNVcgZSLtkFfUn74UJHQJgC");

#[program]
pub mod sigverify {
    use super::*;

    pub fn verify_risk_signature(
        ctx: Context<VeriFyRiskAccounts>,
        args: VerifyRangeArgs,
    ) -> Result<()> {
        ctx.accounts.verify(args)
    }
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct VerifyRangeArgs {
    pub signature: Vec<u8>,
    pub message: Vec<u8>,
}

#[derive(Accounts)]
pub struct VeriFyRiskAccounts<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
}

impl<'info> VeriFyRiskAccounts<'info> {
    pub fn verify(&self, args: VerifyRangeArgs) -> Result<()> {
        // Step 1: Extract the signature and message from the instruction data (args).
        let user_key = self.signer.key();
        let signature = args.signature;
        let message = args.message;

        // Step 2: Verify the signature using the backend's public key (the backend signed the attestation).
        let backend_pubkey = Pubkey::from_str_const(constants::BACKEND_PUBKEY);
        ScoreVerifier::sig_verify(&backend_pubkey.to_bytes(), &signature, &message)?;

        // Step 3: Extract the timestamp and pubkey from the message and perform additional checks.
        let ExtractedMessage {
            timestamp,
            riskscore_pubkey,
            risk_call_id,
        } = ScoreVerifier::extract_message(&message)?;

        require_keys_eq!(user_key, riskscore_pubkey, CustomErrorCode::SignersMismatch);

        let clock = Clock::get()?;
        let current_timestamp = clock.unix_timestamp as u64;

        let time_diff = current_timestamp.saturating_sub(timestamp);
        require!(
            time_diff <= constants::MAX_SCORE_LIFETIME,
            CustomErrorCode::ScoreLifetimeExpired
        );

        msg!(
            "Signature verified successfully for risk call ID: {}",
            risk_call_id
        );
        msg!("User can now be granted access to the protocol.");
        Ok(())
    }
}
