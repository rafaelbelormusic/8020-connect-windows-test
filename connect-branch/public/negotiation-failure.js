// Preserve only a fixed cause category; never persist browser SDP/error text.
export function negotiationFailureKind(error){
 const message=String(error?.message??'');
 if(/Failed to set SSL role for the transport/i.test(message))return 'ssl-role';
 if(/DTLS[^\n]{0,100}role[^\n]{0,100}(?:conflict|mismatch)/i.test(message))return 'dtls-role';
 if(/RTP extension ID reassignment not supported\b/i.test(message))return 'extmap-reassignment';
 return null;
}
// Existing scoped, rate-limited recovery; no SDP/security rewriting.
export function recoverableNegotiationFailure(error){return negotiationFailureKind(error)!==null;}
