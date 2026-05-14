import { google } from 'googleapis';

export const SHEET_HEADERS = [
  'Run ID',
  'Collected At',
  'Username',
  'Profile URL',
  'Full Name',
  'Bio',
  'External URL',
  'Followers',
  'Following',
  'Posts',
  'Category',
  'Lead Score',
  'Fit',
  'Reason',
  'Pain Points',
  'Suggested Opener',
  'Recent Captions',
  'Source Query',
];

function buildAuth(config) {
  if (config.google.applicationCredentials) {
    return new google.auth.GoogleAuth({
      keyFile: config.google.applicationCredentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  return new google.auth.JWT({
    email: config.google.serviceAccountEmail,
    key: config.google.privateKey.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}

export class GoogleSheetsSink {
  constructor(config) {
    this.config = config;
    this.sheets = google.sheets({ version: 'v4', auth: buildAuth(config) });
  }

  async ensureHeaders() {
    const { sheetId, tab } = this.config.google;
    const range = `${tab}!A1:R1`;
    const current = await this.sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range,
    });

    const hasHeaders = current.data.values?.[0]?.length;
    if (hasHeaders) return;

    await this.sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range,
      valueInputOption: 'RAW',
      requestBody: {
        values: [SHEET_HEADERS],
      },
    });
  }

  async appendLeads(leads) {
    if (!leads.length) return;
    await this.ensureHeaders();

    await this.sheets.spreadsheets.values.append({
      spreadsheetId: this.config.google.sheetId,
      range: `${this.config.google.tab}!A:R`,
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      requestBody: {
        values: leads.map((lead) => [
          lead.runId,
          lead.collectedAt,
          lead.username,
          lead.profileUrl,
          lead.fullName,
          lead.bio,
          lead.externalUrl,
          lead.followers,
          lead.following,
          lead.posts,
          lead.category,
          lead.leadScore,
          lead.fit,
          lead.reason,
          lead.painPoints,
          lead.suggestedOpener,
          lead.recentCaptions.join('\n'),
          lead.sourceQuery,
        ]),
      },
    });
  }
}
