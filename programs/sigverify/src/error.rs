use anchor_lang::prelude::*;

#[error_code]
pub enum CustomErrorCode {
    #[msg("Custom error message")]
    CustomError,
    #[msg("Timestamp Parsing Failed")]
    TimestampParsingFailed,
    #[msg("Pubkey Parsing Failed")]
    PubkeyParsingFailed,
    #[msg("Wrong Message Split Length")]
    WrongMessageSplitLength,
    #[msg("Signers Key Does not Match Message's Expected Key")]
    SignersMismatch,
    #[msg("Couldnt Verify Signature")]
    CouldntVerifySignature,
    #[msg("Score Lifetime has Expired")]
    ScoreLifetimeExpired,
}
