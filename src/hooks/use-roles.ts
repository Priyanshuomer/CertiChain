import { useQuery } from "@tanstack/react-query";
import { useWallet } from "./use-wallet";
import { fetchOwners, fetchOrgStatus, fetchStudentCertificates, isDemoMode } from "@/lib/chain";
import { useMounted } from "./use-mounted";
import { ORG_STATUS } from "@/lib/types";

export interface Roles {
  address: string | null;
  registryOwner: string | null;
  nftOwner: string | null;
  isRegistryAdmin: boolean;
  isNftAdmin: boolean;
  isAdmin: boolean;
  orgStatus: 0 | 1 | 2 | 3;
  isApprovedOrg: boolean;
  isStudent: boolean;
  loading: boolean;
  /** true when the on-chain role lookup failed, so the values above are unknown */
  isError: boolean;
  refetch: () => void;
}

export function useRoles(): Roles {
  const { address } = useWallet();
  const mounted = useMounted();
  const demo = mounted && isDemoMode();

  const q = useQuery({
    queryKey: ["roles", address?.toLowerCase() ?? "none", demo],
    enabled: mounted && !!address,
    staleTime: 15_000,
    retry: 2,
    queryFn: async () => {
      const [owners, orgStatus, certs] = await Promise.all([
        fetchOwners(),
        fetchOrgStatus(address!),
        fetchStudentCertificates(address!).catch(() => [] as number[]),
      ]);
      return { owners, orgStatus, isStudent: certs.length > 0 };
    },
  });

  const owners = q.data?.owners;
  const eq = (a: string | null | undefined) =>
    !!a && !!address && a.toLowerCase() === address.toLowerCase();
  const isRegistryAdmin = eq(owners?.registryOwner);
  const isNftAdmin = eq(owners?.nftOwner);

  return {
    address,
    registryOwner: owners?.registryOwner ?? null,
    nftOwner: owners?.nftOwner ?? null,
    isRegistryAdmin,
    isNftAdmin,
    isAdmin: isRegistryAdmin || isNftAdmin,
    orgStatus: q.data?.orgStatus ?? ORG_STATUS.Unregistered,
    isApprovedOrg: q.data?.orgStatus === ORG_STATUS.Approved,
    isStudent: q.data?.isStudent ?? false,
    loading: !mounted || (q.isLoading && !!address),
    isError: q.isError,
    refetch: () => void q.refetch(),
  };
}