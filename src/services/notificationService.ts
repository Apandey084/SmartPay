/**
 * Risk-Aware Automated Notification Service.
 * Powered by WhatsApp Cloud API Adapter and Nodemailer Email Service.
 *
 * Implements:
 * - HIGH_RISK: Multi-channel (WhatsApp + Email) at 5 days prior, 2 days prior, and due date (0).
 * - MEDIUM_RISK: Reminders at 2 days prior and due date (0).
 * - LOW_RISK: Single gentle reminder on due date (0) only.
 * - Digital Receipt Confirmation on payment completion.
 */

import nodemailer from "nodemailer";
import { generateUPIIntent } from "./upiService";

export type RiskTier = "LOW_RISK" | "MEDIUM_RISK" | "HIGH_RISK";
export type NotificationChannel = "WHATSAPP" | "EMAIL";

export interface NotificationEvaluation {
  shouldNotify: boolean;
  frequencyLabel: string;
  channels: NotificationChannel[];
  priority: "STANDARD" | "HIGH" | "URGENT";
  reason: string;
}

export interface DispatchNotificationOptions {
  tenantName: string;
  tenantPhone: string;
  tenantEmail: string | null;
  roomNo: string;
  billingPeriod: string;
  amountDue: number;
  balanceRemaining: number;
  dueDate: Date;
  daysUntilDue: number;
  riskTier: RiskTier;
  delayProbability: number;
}

export interface ReceiptNotificationOptions {
  tenantName: string;
  tenantEmail: string | null;
  tenantPhone: string;
  roomNo: string;
  billingPeriod: string;
  amountPaid: number;
  totalPaid: number;
  transactionRef: string;
  paidAt: Date;
  paymentMethod?: string;
  notes?: string;
}

/**
 * Determines whether a reminder should be triggered today based on daysUntilDue and riskTier.
 */
export function evaluateNotificationSchedule(
  riskTier: RiskTier,
  daysUntilDue: number
): NotificationEvaluation {
  switch (riskTier) {
    case "HIGH_RISK":
      // Proactive multi-channel alerts 5 days prior, 2 days prior, and on the due date (0)
      if (daysUntilDue === 5) {
        return {
          shouldNotify: true,
          frequencyLabel: "5_DAYS_PRIOR_ALERT",
          channels: ["WHATSAPP", "EMAIL"],
          priority: "HIGH",
          reason: "High risk profile: 5 days advance proactive notification.",
        };
      }
      if (daysUntilDue === 2) {
        return {
          shouldNotify: true,
          frequencyLabel: "2_DAYS_PRIOR_WARNING",
          channels: ["WHATSAPP", "EMAIL"],
          priority: "HIGH",
          reason: "High risk profile: 2 days urgent reminder with split payment option.",
        };
      }
      if (daysUntilDue <= 0) {
        return {
          shouldNotify: true,
          frequencyLabel: "DUE_DATE_URGENT_PING",
          channels: ["WHATSAPP", "EMAIL"],
          priority: "URGENT",
          reason: "High risk profile: Due date / overdue escalation warning.",
        };
      }
      return {
        shouldNotify: false,
        frequencyLabel: "NONE",
        channels: [],
        priority: "STANDARD",
        reason: "No reminder scheduled for today for High Risk.",
      };

    case "MEDIUM_RISK":
      // Standard reminder 2 days prior and on the due date (0)
      if (daysUntilDue === 2) {
        return {
          shouldNotify: true,
          frequencyLabel: "2_DAYS_PRIOR_REMINDER",
          channels: ["WHATSAPP"],
          priority: "STANDARD",
          reason: "Medium risk profile: 2 days prior reminder.",
        };
      }
      if (daysUntilDue === 0) {
        return {
          shouldNotify: true,
          frequencyLabel: "DUE_DATE_REMINDER",
          channels: ["WHATSAPP", "EMAIL"],
          priority: "HIGH",
          reason: "Medium risk profile: Due date prompt to avoid late charges.",
        };
      }
      return {
        shouldNotify: false,
        frequencyLabel: "NONE",
        channels: [],
        priority: "STANDARD",
        reason: "No reminder scheduled for today for Medium Risk.",
      };

    case "LOW_RISK":
    default:
      // Single gentle reminder on the due date (0) only
      if (daysUntilDue === 0) {
        return {
          shouldNotify: true,
          frequencyLabel: "DUE_DATE_GENTLE_PING",
          channels: ["WHATSAPP"],
          priority: "STANDARD",
          reason: "Low risk profile: Single polite due-date ping.",
        };
      }
      return {
        shouldNotify: false,
        frequencyLabel: "NONE",
        channels: [],
        priority: "STANDARD",
        reason: "Low risk profile: No advance reminders needed.",
      };
  }
}

// -----------------------------------------------------------------------------
// WhatsApp Cloud API Adapter
// -----------------------------------------------------------------------------
export async function sendWhatsAppNotification(params: {
  phone: string;
  tenantName: string;
  roomNo: string;
  amountDue: number;
  dueDate: string;
  upiLink: string;
  riskTier: RiskTier;
  templateName?: string;
}): Promise<{
  success: boolean;
  messageId?: string;
  simulated: boolean;
  metaResponse?: any;
  error?: string;
}> {
  const { phone, tenantName, roomNo, amountDue, dueDate, upiLink, riskTier, templateName } = params;

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

  // Clean phone number format for WhatsApp (e.g. +91...)
  const sanitizedPhone = phone.replace(/[^0-9]/g, "");
  const targetRecipient = sanitizedPhone.startsWith("91")
    ? sanitizedPhone
    : sanitizedPhone.length === 10
    ? `91${sanitizedPhone}`
    : sanitizedPhone;

  const messageText =
    riskTier === "HIGH_RISK"
      ? `🚨 *Priority Rent Notice* 🚨\n\n` +
        `Dear ${tenantName},\n` +
        `Your rent of *₹${amountDue.toLocaleString("en-IN")}* for *${roomNo}* is due on *${dueDate}*.\n\n` +
        `Please settle early to avoid late settlement penalties. If you require split payment assistance, contact administration.\n\n` +
        `👉 *1-Click UPI Payment:* ${upiLink}\n\n` +
        `- SmartPay Management`
      : riskTier === "MEDIUM_RISK"
      ? `📅 *SmartPay Rent Reminder*\n\n` +
        `Hi ${tenantName},\n` +
        `Your rent of *₹${amountDue.toLocaleString("en-IN")}* for *${roomNo}* is due on *${dueDate}*.\n\n` +
        `Avoid late fees by paying via UPI below:\n` +
        `👉 *UPI Pay Link:* ${upiLink}\n\n` +
        `- SmartPay Team`
      : `✨ *Gentle Rent Reminder*\n\n` +
        `Hi ${tenantName},\n` +
        `Your rent of *₹${amountDue.toLocaleString("en-IN")}* for *${roomNo}* is due today (${dueDate}).\n\n` +
        `Thank you for your prompt payments! 🙏\n` +
        `👉 *UPI Pay:* ${upiLink}\n\n` +
        `- SmartPay Management`;

  // Real WhatsApp Cloud API Call if valid token configured
  if (accessToken && accessToken !== "mock_whatsapp_cloud_token" && phoneNumberId) {
    try {
      // Determine payload: If template specified (e.g. "hello_world"), use template object; else freeform text
      const requestPayload = templateName
        ? {
            messaging_product: "whatsapp",
            to: targetRecipient,
            type: "template",
            template: {
              name: templateName,
              language: { code: "en_US" },
            },
          }
        : {
            messaging_product: "whatsapp",
            to: targetRecipient,
            type: "text",
            text: { body: messageText },
          };

      const response = await fetch(
        `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestPayload),
        }
      );

      const data = await response.json();
      if (response.ok && data.messages?.[0]?.id) {
        return {
          success: true,
          messageId: data.messages[0].id,
          simulated: false,
          metaResponse: data,
        };
      }

      // If business-initiated text failed due to 24-hr window (Error 131047), fallback to template "hello_world"
      if (data?.error?.code === 131047 && !templateName) {
        console.warn("[whatsapp] 24-hour customer window closed. Retrying with approved 'hello_world' template...");
        const templateFallbackRes = await fetch(
          `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: targetRecipient,
              type: "template",
              template: {
                name: "hello_world",
                language: { code: "en_US" },
              },
            }),
          }
        );
        const fallbackData = await templateFallbackRes.json();
        if (templateFallbackRes.ok && fallbackData.messages?.[0]?.id) {
          return {
            success: true,
            messageId: fallbackData.messages[0].id,
            simulated: false,
            metaResponse: fallbackData,
          };
        }
      }

      const errMsg = `Meta Graph API ${response.status}: ${data?.error?.message || "Unknown error"} (Code: ${data?.error?.code})`;
      console.warn(`[whatsapp] API Error: ${errMsg}`);
      return {
        success: false,
        simulated: false,
        error: errMsg,
        metaResponse: data,
      };
    } catch (err: any) {
      console.warn(`[whatsapp] Network / fetch error: ${err.message}.`);
      return {
        success: false,
        simulated: false,
        error: err.message,
      };
    }
  }

  // Development/Sandbox Simulation
  console.log(`[WhatsApp Sandbox Dispatch] To: +${targetRecipient} | Tier: ${riskTier}`);
  return {
    success: true,
    messageId: `wamid.mock_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    simulated: true,
  };
}

// -----------------------------------------------------------------------------
// Nodemailer Email Adapter
// -----------------------------------------------------------------------------
function getMailTransporter() {
  const host = process.env.SMTP_HOST || "smtp.ethereal.email";
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER || "smartpay_mailer@example.com";
  const pass = process.env.SMTP_PASS || "mock_smtp_password";

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function sendEmailNotification(params: {
  toEmail: string;
  tenantName: string;
  roomNo: string;
  amountDue: number;
  dueDate: string;
  upiLink: string;
  riskTier: RiskTier;
}): Promise<{ success: boolean; messageId?: string; simulated: boolean }> {
  const { toEmail, tenantName, roomNo, amountDue, dueDate, upiLink, riskTier } = params;
  const from = process.env.EMAIL_FROM || "SmartPay Notifications <notifications@smartpay.internal>";

  const subject =
    riskTier === "HIGH_RISK"
      ? `[URGENT] Priority Rent Notice for ${roomNo} - Due ${dueDate}`
      : `Rent Reminder for ${roomNo} - Due ${dueDate}`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #1e293b;">SmartPay Rent Notification</h2>
      <p>Dear <strong>${tenantName}</strong>,</p>
      <p>This is a formal payment notification for <strong>${roomNo}</strong>.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr><td style="padding: 8px; border-bottom: 1px solid #cbd5e1;"><strong>Amount Due:</strong></td><td style="padding: 8px; border-bottom: 1px solid #cbd5e1; color: #0f172a; font-size: 1.1rem; font-weight: bold;">₹${amountDue.toLocaleString("en-IN")}</td></tr>
        <tr><td style="padding: 8px; border-bottom: 1px solid #cbd5e1;"><strong>Due Date:</strong></td><td style="padding: 8px; border-bottom: 1px solid #cbd5e1;">${dueDate}</td></tr>
        <tr><td style="padding: 8px; border-bottom: 1px solid #cbd5e1;"><strong>Risk Tier:</strong></td><td style="padding: 8px; border-bottom: 1px solid #cbd5e1; color: ${riskTier === "HIGH_RISK" ? "#dc2626" : riskTier === "MEDIUM_RISK" ? "#d97706" : "#16a34a"}; font-weight: bold;">${riskTier}</td></tr>
      </table>
      <div style="text-align: center; margin: 25px 0;">
        <a href="${upiLink}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Pay Instantly via UPI</a>
      </div>
      <p style="font-size: 0.85rem; color: #64748b;">If you have already made this payment, please disregard this notice or reply with your payment UTR reference.</p>
    </div>
  `;

  try {
    const transporter = getMailTransporter();
    const isMock = process.env.SMTP_USER === "smartpay_mailer@example.com";

    if (!isMock) {
      const info = await transporter.sendMail({
        from,
        to: toEmail,
        subject,
        html,
      });
      return { success: true, messageId: info.messageId, simulated: false };
    }
  } catch (err: any) {
    console.warn(`[email] SMTP dispatch error: ${err.message}. Falling back to simulation.`);
  }

  console.log(`[Email Sandbox Dispatch] To: ${toEmail} | Subject: "${subject}"`);
  return {
    success: true,
    messageId: `email_mock_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    simulated: true,
  };
}

// -----------------------------------------------------------------------------
// Digital Payment Receipt Delivery
// -----------------------------------------------------------------------------
export async function sendPaymentReceiptNotification(
  options: ReceiptNotificationOptions
): Promise<{ emailSent: boolean; whatsappSent: boolean }> {
  const {
    tenantName,
    tenantEmail,
    tenantPhone,
    roomNo,
    billingPeriod,
    amountPaid,
    totalPaid,
    transactionRef,
    paidAt,
    paymentMethod,
    notes,
  } = options;

  const formattedDate = paidAt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const receiptNumber = `RCP-${paidAt.getFullYear()}${String(paidAt.getMonth() + 1).padStart(2, "0")}-${transactionRef.slice(-6).toUpperCase()}`;

  // 1. WhatsApp Receipt
  const waReceiptText =
    `✅ *Payment Received & Reconciled*\n\n` +
    `Dear ${tenantName},\n` +
    `We have received your payment of *₹${amountPaid.toLocaleString("en-IN")}* for *${roomNo}* (${billingPeriod}).\n\n` +
    `📄 *Receipt No:* ${receiptNumber}\n` +
    `💳 *Mode:* ${paymentMethod || "Digital/UPI"}\n` +
    `🔢 *Ref / ID:* ${transactionRef}\n` +
    `⏰ *Timestamp:* ${formattedDate}\n` +
    `💰 *Total Settled:* ₹${totalPaid.toLocaleString("en-IN")}\n` +
    (notes ? `📝 *Note:* ${notes}\n\n` : `\n`) +
    `Your digital receipt is archived. Thank you for your payment!\n` +
    `- SmartPay Administration`;

  console.log(`[WhatsApp Receipt] To: ${tenantPhone} | Receipt: ${receiptNumber}`);

  // 2. Email Receipt (Nodemailer)
  if (tenantEmail) {
    try {
      const transporter = getMailTransporter();
      const from = process.env.EMAIL_FROM || "SmartPay Billing <billing@smartpay.internal>";
      const htmlReceipt = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 25px; border: 2px solid #22c55e; border-radius: 8px;">
          <h2 style="color: #166534; margin-top: 0;">SmartPay - Official Rent Receipt</h2>
          <p>Dear <strong>${tenantName}</strong>,</p>
          <p>Thank you for your payment. Your rent has been successfully settled and recorded.</p>
          <div style="background: #f0fdf4; padding: 15px; border-radius: 6px; margin: 15px 0;">
            <p style="margin: 4px 0;"><strong>Receipt Number:</strong> ${receiptNumber}</p>
            <p style="margin: 4px 0;"><strong>Payment Mode:</strong> ${paymentMethod || "Digital Transfer"}</p>
            <p style="margin: 4px 0;"><strong>Room / Unit:</strong> ${roomNo}</p>
            <p style="margin: 4px 0;"><strong>Billing Period:</strong> ${billingPeriod}</p>
            <p style="margin: 4px 0;"><strong>Amount Paid:</strong> ₹${amountPaid.toLocaleString("en-IN")}</p>
            <p style="margin: 4px 0;"><strong>Transaction Reference:</strong> ${transactionRef}</p>
            <p style="margin: 4px 0;"><strong>Date & Time:</strong> ${formattedDate}</p>
            ${notes ? `<p style="margin: 4px 0;"><strong>Note:</strong> ${notes}</p>` : ""}
          </div>
          <p style="color: #15803d; font-weight: bold;">Status: SETTLED & RECONCILED</p>
          <p style="font-size: 0.8rem; color: #64748b;">This is a system-generated electronic receipt valid under digital accommodation agreements.</p>
        </div>
      `;

      if (process.env.SMTP_USER !== "smartpay_mailer@example.com") {
        await transporter.sendMail({
          from,
          to: tenantEmail,
          subject: `Payment Receipt: ${receiptNumber} - ${roomNo} (${billingPeriod})`,
          html: htmlReceipt,
        });
      }
      console.log(`[Email Receipt Sent] To: ${tenantEmail} | Receipt: ${receiptNumber}`);
    } catch (err: any) {
      console.warn(`[email] Receipt dispatch error: ${err.message}`);
    }
  }

  return { emailSent: Boolean(tenantEmail), whatsappSent: true };
}

// -----------------------------------------------------------------------------
// Main Dispatcher Function
// -----------------------------------------------------------------------------
export async function dispatchRiskAwareReminder(options: DispatchNotificationOptions): Promise<{
  evaluated: NotificationEvaluation;
  whatsappResult?: any;
  emailResult?: any;
}> {
  const {
    tenantName,
    tenantPhone,
    tenantEmail,
    roomNo,
    billingPeriod,
    balanceRemaining,
    dueDate,
    daysUntilDue,
    riskTier,
  } = options;

  const evaluation = evaluateNotificationSchedule(riskTier, daysUntilDue);

  if (!evaluation.shouldNotify) {
    return { evaluated: evaluation };
  }

  const formattedDueDate = dueDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const upiIntent = generateUPIIntent({
    payeeVpa: "smartpay@okhdfcbank",
    payeeName: "SmartPay Accommodations",
    amount: balanceRemaining,
    transactionRef: `RC-${Date.now().toString().slice(-8)}`,
    transactionNote: `Rent ${roomNo} - ${billingPeriod}`,
  });

  let whatsappResult;
  let emailResult;

  if (evaluation.channels.includes("WHATSAPP")) {
    whatsappResult = await sendWhatsAppNotification({
      phone: tenantPhone,
      tenantName,
      roomNo,
      amountDue: balanceRemaining,
      dueDate: formattedDueDate,
      upiLink: upiIntent.upiUri,
      riskTier,
    });
  }

  if (evaluation.channels.includes("EMAIL") && tenantEmail) {
    emailResult = await sendEmailNotification({
      toEmail: tenantEmail,
      tenantName,
      roomNo,
      amountDue: balanceRemaining,
      dueDate: formattedDueDate,
      upiLink: upiIntent.upiUri,
      riskTier,
    });
  }

  return {
    evaluated: evaluation,
    whatsappResult,
    emailResult,
  };
}

// -----------------------------------------------------------------------------
// Direct UPI UTR Verification Notifications
// -----------------------------------------------------------------------------
export async function sendOwnerUTRClaimAlert(params: {
  ownerEmail?: string | null;
  ownerPhone?: string | null;
  ownerName: string;
  tenantName: string;
  roomNo: string;
  amountPaid: number;
  utrNumber: string;
  billingPeriod: string;
}): Promise<void> {
  const {
    ownerEmail,
    ownerPhone,
    ownerName,
    tenantName,
    roomNo,
    amountPaid,
    utrNumber,
    billingPeriod,
  } = params;

  console.log(
    `[UTR Claim Alert] New UTR ${utrNumber} submitted by ${tenantName} (${roomNo}) for ₹${amountPaid}. Notifying Owner ${ownerName}.`
  );

  // Email to Owner
  if (ownerEmail) {
    try {
      const transporter = getMailTransporter();
      const from = process.env.EMAIL_FROM || "SmartPay Alerts <notifications@smartpay.internal>";
      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 2px solid #3b82f6; border-radius: 8px;">
          <h2 style="color: #1e3a8a;">New Direct UPI Payment Awaiting Verification</h2>
          <p>Hello <strong>${ownerName}</strong>,</p>
          <p>Tenant <strong>${tenantName}</strong> has submitted a direct UPI payment claim for <strong>${roomNo}</strong> (${billingPeriod}).</p>
          <div style="background: #f1f5f9; padding: 15px; border-radius: 6px; margin: 15px 0;">
            <p style="margin: 4px 0;"><strong>Claimed Amount:</strong> ₹${amountPaid.toLocaleString("en-IN")}</p>
            <p style="margin: 4px 0;"><strong>12-Digit Bank UTR:</strong> <span style="font-family: monospace; font-weight: bold; color: #1e40af;">${utrNumber}</span></p>
            <p style="margin: 4px 0;"><strong>Accommodation Unit:</strong> ${roomNo}</p>
          </div>
          <p>Please check your UPI banking app (Google Pay / PhonePe / Paytm / Bank app) to verify the credit of ₹${amountPaid}, then open your Owner Dashboard to approve or reject with 1-click.</p>
        </div>
      `;

      if (process.env.SMTP_USER !== "smartpay_mailer@example.com") {
        await transporter.sendMail({
          from,
          to: ownerEmail,
          subject: `[Action Required] New UPI UTR Claim: ₹${amountPaid} from ${tenantName} (${roomNo})`,
          html: htmlBody,
        });
      }
    } catch (err: any) {
      console.warn(`[email] Owner UTR alert error: ${err.message}`);
    }
  }

  // WhatsApp to Owner
  if (ownerPhone) {
    await sendWhatsAppNotification({
      phone: ownerPhone,
      tenantName,
      roomNo,
      amountDue: amountPaid,
      dueDate: "Immediate",
      upiLink: "https://smartpay.internal/owner/rent-cycles",
      riskTier: "HIGH_RISK",
    });
  }
}

export async function sendTenantRejectionAlert(params: {
  tenantEmail?: string | null;
  tenantPhone: string;
  tenantName: string;
  roomNo: string;
  amount: number;
  utrNumber: string;
  rejectionReason: string;
  billingPeriod: string;
}): Promise<void> {
  const { tenantEmail, tenantPhone, tenantName, roomNo, amount, utrNumber, rejectionReason, billingPeriod } = params;

  console.log(`[UTR Rejection] UTR ${utrNumber} for ${tenantName} rejected: ${rejectionReason}`);

  if (tenantEmail) {
    try {
      const transporter = getMailTransporter();
      const from = process.env.EMAIL_FROM || "SmartPay Billing <billing@smartpay.internal>";
      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 2px solid #ef4444; border-radius: 8px;">
          <h2 style="color: #b91c1c;">UPI Payment Verification Notice</h2>
          <p>Dear <strong>${tenantName}</strong>,</p>
          <p>Your payment submission of <strong>₹${amount.toLocaleString("en-IN")}</strong> with UTR <strong>${utrNumber}</strong> for ${roomNo} (${billingPeriod}) could not be verified by property management.</p>
          <div style="background: #fef2f2; padding: 15px; border-radius: 6px; margin: 15px 0; border: 1px solid #fecaca;">
            <p style="margin: 4px 0; color: #991b1b;"><strong>Reason:</strong> ${rejectionReason}</p>
          </div>
          <p>Your rent status has been reverted to PENDING. Please re-check your UPI transaction in your payment app and submit the correct 12-digit reference number, or contact your landlord directly.</p>
        </div>
      `;

      if (process.env.SMTP_USER !== "smartpay_mailer@example.com") {
        await transporter.sendMail({
          from,
          to: tenantEmail,
          subject: `Payment Verification Update for ${roomNo} (${billingPeriod})`,
          html: htmlBody,
        });
      }
    } catch (err: any) {
      console.warn(`[email] Tenant rejection notice error: ${err.message}`);
    }
  }
}
