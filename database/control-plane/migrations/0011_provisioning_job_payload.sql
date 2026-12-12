-- payload : données de création (le mot de passe initial n'y figure que haché) ; run_after : reprise avec délai.
ALTER TABLE provisioning_jobs
  ADD COLUMN payload JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN run_after TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE INDEX provisioning_jobs_claim_idx ON provisioning_jobs (status, run_after);
