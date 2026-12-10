import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Gift, Check, Mail, Wallet, Truck, Calendar, Code, ExternalLink, Copy, CheckCircle2,
} from "lucide-react";
import { useState } from "react";
import type { DeliveryMethod } from "@/types/delivery";
import { DELIVERY_METHOD_LABELS } from "@/types/delivery";

interface ClaimConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  rewardTitle: string;
  isLoading?: boolean;
  // Status-based pricing info
  userTierName: string;
  userPrice: number;
  originalPrice: number;
  isFree: boolean;
  discount: number;
  // Balance info
  currentBalance: number;
  // Delivery info
  deliveryMethod?: DeliveryMethod | null;
  // Success state
  showSuccess?: boolean;
  claimCode?: string | null;
  onViewClaims?: () => void;
}

// The reward page's stage colours: dark in both themes, 0 radius, off-white on the one action.
const HEAD = "'Barlow Condensed', sans-serif";
const MONO = "'DM Mono', monospace";
const ACTION = '#EDEDE6'; // the action colour: off-white (lime shows once, on the page)
const CARD = '#1C1C1A';
const INK = '#131313';
const TEXT = '#EDEDE6';
const QUIET = '#96968E';
const LINE = '#383833';
const label = { fontFamily: MONO, fontSize: 12, color: QUIET } as const;
const row = "flex items-center justify-between gap-4";
const hairline = { borderTop: `1px solid ${LINE}` } as const;

// Icon by delivery method. The icon says how the reward is delivered, not that it has been.
function getDeliveryIcon(method: DeliveryMethod | null | undefined): React.ReactNode {
  const p = { size: 20, strokeWidth: 1.5, color: TEXT } as const;
  switch (method) {
    case 'instant_code':
      return <Code {...p} />;
    case 'email':
      return <Mail {...p} />;
    case 'wallet_transfer':
      return <Wallet {...p} />;
    case 'shipping':
      return <Truck {...p} />;
    case 'platform_delivery':
      return <ExternalLink {...p} />;
    case 'scheduling':
      return <Calendar {...p} />;
    case 'manual':
      return <CheckCircle2 {...p} />;
    default:
      return <Gift {...p} />;
  }
}

// Success wording. A claim is recorded as pending: nothing has been sent or
// delivered yet, so the only special case is a code that is actually present.
function getDeliverySuccessContent(
  method: DeliveryMethod | null | undefined,
  hasCode: boolean,
): {
  icon: React.ReactNode;
  title: string;
  description: string;
} {
  const icon = getDeliveryIcon(method);
  if (method === 'instant_code' && hasCode) {
    return {
      icon,
      title: "Your code",
      description: "Copy it now and keep it somewhere safe.",
    };
  }
  return {
    icon,
    title: "Claim received",
    description: "Your claim is in. You can follow it in My Claims.",
  };
}

export function ClaimConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  rewardTitle,
  isLoading = false,
  userTierName,
  userPrice,
  originalPrice,
  isFree,
  discount,
  currentBalance,
  deliveryMethod,
  showSuccess = false,
  claimCode,
  onViewClaims,
}: ClaimConfirmationDialogProps) {
  const [codeCopied, setCodeCopied] = useState(false);
  const savings = originalPrice - userPrice;
  const newBalance = currentBalance - userPrice;

  const successContent = getDeliverySuccessContent(deliveryMethod, !!claimCode);

  const handleCopyCode = async () => {
    if (claimCode) {
      await navigator.clipboard.writeText(claimCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    }
  };

  const contentClass = "reward-dark reward-stage sm:max-w-md border";
  const contentStyle = { background: CARD, borderColor: LINE, color: TEXT } as const;
  const quietButton = "h-11 px-5 border bg-transparent text-[#EDEDE6] hover:bg-[#252523] hover:text-[#EDEDE6] w-full sm:w-auto mt-0";
  const actionButton = "h-11 px-5 w-full sm:w-auto font-semibold hover:opacity-90";

  // Success State
  if (showSuccess) {
    return (
      <AlertDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <AlertDialogContent className={contentClass} style={contentStyle}>
          <div className="space-y-5 py-2">
            <div className="flex items-center gap-3">
              {successContent.icon}
              <AlertDialogTitle style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', fontSize: 28, lineHeight: 1 }}>
                {successContent.title}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription style={{ color: '#C4C4BC' }}>
              {successContent.description}
            </AlertDialogDescription>

            {/* Reward Title */}
            <p className="pt-4" style={hairline}>{rewardTitle}</p>

            {/* Code Display for instant_code */}
            {deliveryMethod === 'instant_code' && claimCode && (
              <div className="w-full p-4 border" style={{ borderColor: LINE, background: '#252523' }}>
                <p className="mb-2" style={label}>Your Reward Code</p>
                <div className={row}>
                  <code className="text-xl font-bold tracking-widest" style={{ fontFamily: MONO }}>
                    {claimCode}
                  </code>
                  <button type="button" onClick={handleCopyCode} aria-label="Copy code" className="h-8 w-8 inline-flex items-center justify-center">
                    {codeCopied ? (
                      <Check size={16} strokeWidth={1.5} color={ACTION} />
                    ) : (
                      <Copy size={16} strokeWidth={1.5} color={TEXT} />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Delivery Method Info */}
            {deliveryMethod && DELIVERY_METHOD_LABELS[deliveryMethod] && (
              <div className={row}>
                <span style={label}>Delivery:</span>
                <span className="text-base">{DELIVERY_METHOD_LABELS[deliveryMethod].label}</span>
              </div>
            )}

            {/* Balance Update */}
            {!isFree && (
              <div className={`${row} pt-4`} style={hairline}>
                <span style={label}>New Balance:</span>
                <span className="font-bold">{newBalance} Claims</span>
              </div>
            )}
          </div>

          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            {onViewClaims && (
              <button type="button" onClick={onViewClaims} className={quietButton} style={{ borderColor: LINE }}>
                View My Claims
              </button>
            )}
            <AlertDialogAction onClick={onClose} className={actionButton} style={{ background: ACTION, color: INK }}>
              Continue Browsing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  // Confirmation State
  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className={contentClass} style={contentStyle}>
        <AlertDialogHeader>
          <AlertDialogTitle style={{ fontFamily: HEAD, fontWeight: 800, textTransform: 'uppercase', fontSize: 28, lineHeight: 1 }}>
            Confirm Claim
          </AlertDialogTitle>
          <AlertDialogDescription className="text-left" style={{ color: '#C4C4BC' }}>
            You're about to claim <span className="font-medium text-[#EDEDE6]">"{rewardTitle}"</span>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4 py-2">
          {/* Your status */}
          <div className={`${row} p-3 border`} style={{ borderColor: LINE }}>
            <div>
              <p className="text-base font-medium">Your Status</p>
              <p style={label}>{userTierName}</p>
            </div>
            <span className="inline-flex items-center gap-1" style={label}>
              <Check size={16} strokeWidth={1.5} />
              Active
            </span>
          </div>

          {/* Your price */}
          <div className="space-y-3 pt-4" style={hairline}>
            <div className={row}>
              <span style={label}>Your Price:</span>
              {isFree ? (
                <span className="text-xl font-bold">FREE</span>
              ) : (
                <span className="text-xl font-bold">{userPrice} Claims</span>
              )}
            </div>

            {discount > 0 && !isFree && (
              <div className={row}>
                <span style={label}>Standard Price:</span>
                <span className="line-through text-sm" style={{ color: QUIET }}>{originalPrice} Claims</span>
              </div>
            )}

            {savings > 0 && (
              <div className={row}>
                <span className="text-base font-medium">Status Savings</span>
                <span className="font-bold">{savings} Claims saved</span>
              </div>
            )}
          </div>

          {/* Delivery Method Preview */}
          {deliveryMethod && DELIVERY_METHOD_LABELS[deliveryMethod] && (
            <div className={`${row} pt-4`} style={hairline}>
              <span style={label}>Delivery:</span>
              <span className="text-base">{DELIVERY_METHOD_LABELS[deliveryMethod].label}</span>
            </div>
          )}

          {!isFree && (
            <div className="space-y-2 pt-4" style={hairline}>
              <div className={row}>
                <span style={label}>Current Balance:</span>
                <span>{currentBalance} Claims</span>
              </div>
              <div className={row}>
                <span style={label}>After Claim:</span>
                <span className="font-medium">{newBalance} Claims</span>
              </div>
            </div>
          )}
        </div>

        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel onClick={onClose} disabled={isLoading} className={quietButton} style={{ borderColor: LINE }}>
            Go Back
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isLoading}
            className={actionButton}
            style={{ background: ACTION, color: INK }}
          >
            {isLoading ? (
              "Processing..."
            ) : isFree ? (
              "Claim for Free"
            ) : (
              `Claim for ${userPrice} Claims`
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
