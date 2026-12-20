import { inviteEmailSubject } from '@dopotluck/shared';
import * as Clipboard from 'expo-clipboard';
import * as MailComposer from 'expo-mail-composer';
import * as SMS from 'expo-sms';
import { Linking, Share } from 'react-native';

/**
 * Invites go out from the host's own phone (no SMS costs for us):
 * Messages for texts, Mail for email. Where those aren't available (e.g. the
 * iOS simulator) we fall back to the system share sheet.
 *
 * Returns false if the host backed out, so nothing should be recorded.
 */
export async function sendByText(phones: string[], message: string): Promise<boolean> {
  if (await SMS.isAvailableAsync()) {
    const { result } = await SMS.sendSMSAsync(phones, message);
    return result !== 'cancelled';
  }
  return shareSheet(message);
}

export async function sendByEmail(
  emails: string[],
  title: string,
  message: string,
): Promise<boolean> {
  if (await MailComposer.isAvailableAsync()) {
    const { status } = await MailComposer.composeAsync({
      bccRecipients: emails,
      subject: inviteEmailSubject(title),
      body: message,
    });
    return status !== MailComposer.MailComposerStatus.CANCELLED;
  }
  return shareSheet(message);
}

export async function shareSheet(message: string): Promise<boolean> {
  const res = await Share.share({ message });
  return res.action !== Share.dismissedAction;
}

export async function shareToWhatsApp(message: string): Promise<boolean> {
  try {
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
    return true;
  } catch {
    return shareSheet(message);
  }
}

export const copyText = (text: string) => Clipboard.setStringAsync(text);
