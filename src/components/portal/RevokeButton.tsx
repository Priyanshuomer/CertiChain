import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { TxButton } from "@/components/certi/TxButton";
import { writeRevokeCertificate } from "@/lib/chain";

export function RevokeButton({
  tokenId, onDone, size = "sm", disabledReason,
}: {
  tokenId: number;
  onDone?: () => void | Promise<void>;
  size?: "sm" | "default";
  disabledReason?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (disabledReason)
    return <Button variant="outline" size={size} disabled title={disabledReason}>Revoke</Button>;
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size={size}>Revoke</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke certificate #{tokenId}?</AlertDialogTitle>
          <AlertDialogDescription>
            This marks the certificate invalid for everyone who verifies it. Only the platform admin (NFT contract owner) can reinstate it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <TxButton
            variant="destructive"
            action={() => writeRevokeCertificate(tokenId)}
            success="Certificate revoked"
            onSuccess={async () => {
              setOpen(false);
              await onDone?.();
            }}
          >
            Revoke certificate
          </TxButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}