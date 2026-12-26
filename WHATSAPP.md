# WhatsApp alerts for new inquiries

When someone uses the contact form, your team gets a WhatsApp message with the person's name and what it is about. The full message, email and phone number stay in the dashboard. Messages caught as spam send no alert.

## Before you start

- **Use a number that is not on WhatsApp.** Meta does not accept a number that is already used in WhatsApp or WhatsApp Business unless that account is deleted first. Do not delete the account customers write to: get another number, or start with the free test number Meta gives you.
- Meta charges for each alert it delivers. The price depends on the country of the number that receives it: [prices](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).
- Only add people who agreed to get these alerts. Meta requires it.

## Connect it

1. **App.** At [developers.facebook.com/apps](https://developers.facebook.com/apps), create an app with the WhatsApp use case and connect your business account.
2. **Number.** Open WhatsApp > API Setup. Copy the **Phone number ID** (not the phone number). With the test number, also add each number that should get alerts to the "To" list there.
3. **Template.** In [WhatsApp Manager > Message templates](https://business.facebook.com/latest/whatsapp_manager/message_templates), create one with these exact details:

   | | |
   |---|---|
   | Category | Utility |
   | Name | `new_inquiry` |
   | Language | English (`en`, not English US) |
   | Body | `New inquiry from {{1}} about {{2}}. Read and reply here: https://www.ux4u.site/dashboard/inquiries` |
   | Examples | `Sara Khan` and `Web design` |

   Meta approves it within about 24 hours. Alerts work only after that.
4. **Key.** In [Business settings](https://business.facebook.com/settings) > System users, add a system user and give it full control of the app and the WhatsApp account. Generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. Choose the longest time offered.
5. **Settings.** Add these to the UX4U hosting settings for Production, then deploy:

   | Setting | Value |
   |---|---|
   | `WHATSAPP_PHONE_NUMBER_ID` | From step 2 |
   | `WHATSAPP_TOKEN` | From step 4 |
   | `WHATSAPP_ALERT_TO` | Who gets the alerts, with country code, separated by commas: `923001234567,923007654321`. Up to 5 |
   | `WHATSAPP_TEMPLATE` | Only if the template has another name |
   | `WHATSAPP_TEMPLATE_LANG` | Only if it has another language, such as `en_US` |

   Keep the key out of chat, email and git.
6. In the dashboard, open Notifications as an owner and press **Send a test**.

## Good to know

- If an alert fails, owners get a notification with the reason, at most one a day. Email and dashboard alerts are not affected.
- When the key runs out, the notification says so. Repeat step 4 and replace `WHATSAPP_TOKEN`.
- Answers to the alert are not read. Reply to the customer from the dashboard.
