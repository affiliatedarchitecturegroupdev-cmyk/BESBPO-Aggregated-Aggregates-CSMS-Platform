# Roles and permissions matrix

Implemented in `packages/domain` (`ROLE_ACTIONS`, `canRecordFunds`, `canApprovePayment`); mirrored from the console prototype.

| Action | Agent | Manager | Finance | Management | QS |
|---|---|---|---|---|---|
| View | x | x | x | x | x |
| Notes | x | x | x | x | x |
| Nudge customer | x | x | | x | |
| Create invoice, cash invoice | x | x | | x | |
| Change order status | | x | | x | |
| Approve EFT / approve payment | | x | | x | |
| Prepare EFT / payment | | | x | | |
| Assign | | x | | x | |
| Moderate content, ads | | x | | x | |
| Validate template | | | | x (interim) | x |
| Final template validation (precedence) | | | | | x |
| Suspend supplier, price changes | | | | x | |
| **Record funds received** | | x | | x | |

Rules: only managers and management record funds; the preparer and approver of a payment must be different people; QS validation has highest precedence, management validates until a QS is hired; every mutation writes `audit_log`; the console is reachable only on its own hostname with 2FA.
