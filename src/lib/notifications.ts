import nodemailer from "nodemailer";
import prisma from "@/lib/prisma";

export type ReminderStage = "T_MINUS_3" | "T_ZERO" | "T_PLUS_3" | "MANUAL" | "RECEIPT";

export interface ReminderRecipientInfo {
  id: string;
  name: string;
  email?: string | null;
  phone: string;
  roomNo: string;
}

export interface ReminderCycleInfo {
  id: string;
  billingPeriod: string;
  amountDue: number;
  balanceDue: number;
  amountPaid: number;
  dueDate: Date;
  lateFeeAmount?: number;
  paymentStatus: string;
}

export interface ReminderOwnerInfo {
  name: string;
  phone?: string | null;
  email?: string | null;
  upiDisplayName?: string | null;
}

export interface NotificationDispatchResult {
  channel: "EMAIL" | "WHATSAPP";
  stage: ReminderStage;
  recipient: string;
  status: "SENT" | "FAILED" | "MOCKED";
  message: string;
  logId?: string;
  error?: string;
}

/**
 * Configure Nodemailer SMTP Transporter
 */
function getEmailTransporter() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 2000,
    greetingTimeout: 2000,
    socketTimeout: 2000,
  });
}

/**
 * Generates context-aware, crisp reminder copy
 */
export function buildReminderMessage(options: {
  stage: ReminderStage;
  tenantName: string;
  roomNo: string;
  amountDue: number;
  balanceDue: number;
  dueDate: Date;
  lateFeeAmount?: number;
  ownerName: string;
  payLink: string;
}): { subject: string; text: string; html: string } {
  const {
    stage,
    tenantName,
    roomNo,
    amountDue,
    balanceDue,
    dueDate,
    lateFeeAmount,
    ownerName,
    payLink,
  } = options;

  const dueFormatted = new Date(dueDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const effectiveDue = balanceDue > 0 ? balanceDue : amountDue;
  const amountStr = `₹${effectiveDue.toLocaleString("en-IN")}`;

  let subject = "";
  let urgency = "";
  let lateWarning = "";

  if (stage === "T_MINUS_3") {
    subject = `Upcoming Rent Reminder: ${amountStr} due on ${dueFormatted}`;
    urgency = `Your rent for ${roomNo} is due in 3 days on ${dueFormatted}.`;
  } else if (stage === "T_ZERO") {
    subject = `Rent Due Today: ${amountStr} for ${roomNo}`;
    urgency = `Today (${dueFormatted}) is the due date for your rent.`;
  } else if (stage === "T_PLUS_3") {
    subject = `URGENT: Overdue Rent Notice (${amountStr}) - Late Fee Warning`;
    const lateFeeNotice = lateFeeAmount && lateFeeAmount > 0 ? ` A late fee of ₹${lateFeeAmount} has been added.` : "";
    urgency = `Your rent for ${roomNo} was due on ${dueFormatted} and is now OVERDUE.${lateFeeNotice}`;
    lateWarning = `To avoid lease disruption or additional daily penalties, please settle immediately.`;
  } else {
    subject = `Rent Payment Notice: ${amountStr} for ${roomNo}`;
    urgency = `Your rent payment of ${amountStr} for ${roomNo} is pending.`;
  }

  const text = `Hello ${tenantName},

${urgency}

Unit: ${roomNo}
Amount Due: ${amountStr}
Due Date: ${dueFormatted}
${lateWarning ? `\nWarning: ${lateWarning}\n` : ""}
Pay directly via UPI or Bank Transfer:
${payLink}

Thank you,
${ownerName} via SmartPay`;

  const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background-color: #FFF8F2; color: #1C1209; padding: 24px; margin: 0;">
  <div style="max-width: 540px; margin: 0 auto; background-color: #FFFFFF; border-radius: 12px; border: 1px solid #F5EDE0; padding: 28px; box-shadow: 0 4px 12px rgba(28,18,9,0.06);">
    <div style="border-bottom: 2px solid #C06B1A; padding-bottom: 12px; margin-bottom: 20px;">
      <h2 style="color: #1C1209; margin: 0; font-size: 22px;">SmartPay Rent Notice</h2>
      <p style="color: #8C7B70; margin: 4px 0 0; font-size: 13px;">${ownerName} &bull; ${roomNo}</p>
    </div>
    <p style="font-size: 15px; line-height: 1.5; color: #1C1209;">Dear <strong>${tenantName}</strong>,</p>
    <p style="font-size: 14px; line-height: 1.6; color: #4A3728;">${urgency}</p>
    
    <div style="background-color: #FFF8F2; border-left: 4px solid #C06B1A; padding: 14px 18px; margin: 20px 0; border-radius: 4px;">
      <div style="font-size: 12px; color: #8C7B70; text-transform: uppercase; font-weight: bold;">Outstanding Balance</div>
      <div style="font-size: 26px; font-weight: bold; color: #1C1209; margin: 4px 0;">${amountStr}</div>
      <div style="font-size: 13px; color: #4A3728;">Due Date: <strong>${dueFormatted}</strong> &bull; Unit: <strong>${roomNo}</strong></div>
    </div>

    ${
      lateWarning
        ? `<div style="background-color: #FFF0ED; border: 1px solid #E88B7A; color: #9B2C16; padding: 10px 14px; border-radius: 6px; font-size: 13px; margin-bottom: 20px;">⚠️ ${lateWarning}</div>`
        : ""
    }

    <div style="text-align: center; margin: 28px 0;">
      <a href="${payLink}" style="background-color: #C06B1A; color: #FFFFFF; padding: 14px 28px; font-size: 15px; font-weight: bold; text-decoration: none; border-radius: 8px; display: inline-block;">Pay Now via 1-Tap UPI</a>
    </div>

    <p style="font-size: 12px; color: #8C7B70; text-align: center; margin-top: 24px; border-top: 1px solid #F5EDE0; padding-top: 14px;">
      Direct zero-commission settlement to property owner. Verified by SmartPay.
    </p>
  </div>
</body>
</html>
`;

  return { subject, text, html };
}

/**
 * Dispatch multi-channel notification (Email + WhatsApp) with audit logging
 */
export async function dispatchEscalationNotification(params: {
  rentCycle: ReminderCycleInfo;
  tenant: ReminderRecipientInfo;
  owner: ReminderOwnerInfo;
  stage: ReminderStage;
  baseUrl?: string;
  mock?: boolean;
}): Promise<NotificationDispatchResult[]> {
  const { rentCycle, tenant, owner, stage } = params;
  const baseUrl = params.baseUrl || process.env.NEXTAUTH_URL || "http://localhost:3000";
  const payLink = `${baseUrl}/pay/${rentCycle.id}`;

  const { subject, text, html } = buildReminderMessage({
    stage,
    tenantName: tenant.name,
    roomNo: tenant.roomNo,
    amountDue: rentCycle.amountDue,
    balanceDue: rentCycle.balanceDue,
    dueDate: rentCycle.dueDate,
    lateFeeAmount: rentCycle.lateFeeAmount,
    ownerName: owner.upiDisplayName || owner.name,
    payLink,
  });

  const results: NotificationDispatchResult[] = [];

  const isMockMode =
    params.mock === true ||
    process.env.NODE_ENV === "test" ||
    process.env.MOCK_NOTIFICATIONS === "true" ||
    !process.env.SMTP_USER ||
    process.env.SMTP_USER.includes("example.com") ||
    process.env.SMTP_USER.includes("mock");

  // 1. Channel: EMAIL
  if (tenant.email) {
    const transporter = getEmailTransporter();
    let emailStatus: "SENT" | "FAILED" | "MOCKED" = "MOCKED";
    let emailError: string | undefined;

    if (transporter && !isMockMode) {
      try {
        await Promise.race([
          transporter.sendMail({
            from: `"SmartPay Rent" <${process.env.SMTP_USER}>`,
            to: tenant.email,
            subject,
            text,
            html,
          }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("SMTP timeout after 1500ms")), 1500)
          ),
        ]);
        emailStatus = "SENT";
      } catch (err: any) {
        console.warn(`[notifications] Email dispatch timed out or failed for ${tenant.email}:`, err.message);
        emailStatus = "FAILED";
        emailError = err.message;
      }
    }

    try {
      const log = await prisma.notificationLog.create({
        data: {
          rentCycleId: rentCycle.id,
          tenantId: tenant.id,
          channel: "EMAIL",
          stage,
          status: emailStatus,
          recipient: tenant.email,
          message: text.slice(0, 500),
        },
      });
      results.push({
        channel: "EMAIL",
        stage,
        recipient: tenant.email,
        status: emailStatus,
        message: text,
        logId: log.id,
        error: emailError,
      });
    } catch (logErr) {
      console.warn("[notifications] Failed to log email notification:", logErr);
    }
  }

  // 2. Channel: WHATSAPP
  if (tenant.phone) {
    const whatsappPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const whatsappToken = process.env.WHATSAPP_ACCESS_TOKEN;
    let waStatus: "SENT" | "FAILED" | "MOCKED" = "MOCKED";
    let waError: string | undefined;

    if (whatsappPhoneId && whatsappToken && !isMockMode) {
      try {
        const cleanPhone = tenant.phone.replace(/\D/g, "");
        const formattedPhone = cleanPhone.startsWith("91") ? cleanPhone : `91${cleanPhone}`;

        const waResponse = await fetch(
          `https://graph.facebook.com/v21.0/${whatsappPhoneId}/messages`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${whatsappToken}`,
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: formattedPhone,
              type: "text",
              text: { body: text },
            }),
            signal: AbortSignal.timeout(1500),
          }
        );

        if (waResponse.ok) {
          waStatus = "SENT";
        } else {
          const errBody = await waResponse.text();
          waStatus = "FAILED";
          waError = `WhatsApp API status ${waResponse.status}: ${errBody}`;
        }
      } catch (err: any) {
        waStatus = "FAILED";
        waError = err.message;
      }
    }

    try {
      const log = await prisma.notificationLog.create({
        data: {
          rentCycleId: rentCycle.id,
          tenantId: tenant.id,
          channel: "WHATSAPP",
          stage,
          status: waStatus,
          recipient: tenant.phone,
          message: text.slice(0, 500),
        },
      });
      results.push({
        channel: "WHATSAPP",
        stage,
        recipient: tenant.phone,
        status: waStatus,
        message: text,
        logId: log.id,
        error: waError,
      });
    } catch (logErr) {
      console.warn("[notifications] Failed to log whatsapp notification:", logErr);
    }
  }

  return results;
}
