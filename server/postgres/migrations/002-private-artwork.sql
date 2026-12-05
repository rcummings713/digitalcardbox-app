-- Keep quota accounting accurate when bytea holds a private object reference.
CREATE FUNCTION platform.artwork_byte_length(value BYTEA) RETURNS BIGINT
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT CASE WHEN substring(value FROM 1 FOR 10)=convert_to('DCB_R2_V1:','UTF8')
 THEN ((convert_from(substring(value FROM 11),'UTF8')::jsonb)->>'bytes')::bigint
 ELSE octet_length(value)::bigint END
$$;
