use crate::error::CustomErrorCode;
use anchor_lang::prelude::*;
use brine_ed25519::sig_verify;
use std::str::FromStr;

pub struct ExtractedMessage {
    pub timestamp: u64,
    pub riskscore_pubkey: Pubkey,
    pub risk_call_id: String,
}

pub struct ScoreVerifier;

impl ScoreVerifier {
    pub fn sig_verify(pubkey: &[u8], sig: &[u8], message: &[u8]) -> Result<()> {
        Ok(
            sig_verify(pubkey, sig, message)
                .map_err(|_| CustomErrorCode::CouldntVerifySignature)?,
        )
    }
    pub fn extract_message(message_bytes: &[u8]) -> Result<ExtractedMessage> {
        let message_string = String::from_utf8_lossy(message_bytes);
        let parts: Vec<&str> = message_string.split('_').collect();
        require_eq!(parts.len(), 3, CustomErrorCode::WrongMessageSplitLength);
        let timestamp_str = parts[0];
        let pubkey_str = parts[1];
        let risk_call_id = parts[2].to_string();
        let timestamp = Self::timestamp_from_string(timestamp_str)?;
        let riskscore_pubkey = Self::pubkey_from_string(pubkey_str)?;
        Ok(ExtractedMessage {
            timestamp,
            riskscore_pubkey,
            risk_call_id,
        })
    }

    pub fn timestamp_from_string(timestamp: &str) -> Result<u64> {
        timestamp
            .parse::<u64>()
            .map_err(|_| CustomErrorCode::TimestampParsingFailed.into())
    }

    pub fn pubkey_from_string(pubkey: &str) -> Result<Pubkey> {
        Pubkey::from_str(pubkey).map_err(|_| CustomErrorCode::PubkeyParsingFailed.into())
    }
}
