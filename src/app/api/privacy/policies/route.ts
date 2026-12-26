import { ok } from "@/lib/api/response";
import { getLegalPolicies } from "@/lib/legal/policies";
import { publicEnv } from "@/lib/env";

export async function GET() {
  const policies = getLegalPolicies({
    legalName: publicEnv.operatorLegalName,
    contactEmail: publicEnv.operatorContactEmail,
    address: publicEnv.operatorAddress,
    jurisdiction: publicEnv.governingJurisdiction,
  });
  return ok({
    policies,
    legalReadinessGatePassed: Boolean(
      publicEnv.operatorLegalName &&
        publicEnv.operatorContactEmail &&
        publicEnv.operatorAddress &&
        publicEnv.governingJurisdiction
    ),
  });
}
