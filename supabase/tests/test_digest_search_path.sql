WITH test_ext AS (
    SELECT encode(extensions.digest('test', 'sha256'), 'hex') AS direct_digest
)
SELECT * FROM test_ext;
