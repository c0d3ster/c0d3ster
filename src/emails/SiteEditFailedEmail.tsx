import * as React from 'react'

export type SiteEditFailedEmailProps = {
  projectName: string
  reason: string
  // True when the change is on the main branch and only the deploy failed
  isMerged: boolean
  editId: string
  pullRequestUrl?: string
}

export const SiteEditFailedEmail = ({
  projectName,
  reason,
  isMerged,
  editId,
  pullRequestUrl,
}: SiteEditFailedEmailProps): React.ReactElement => (
  <div
    style={{
      fontFamily: 'Arial, sans-serif',
      maxWidth: '600px',
      margin: '0 auto',
    }}
  >
    <h1
      style={{
        color: '#16a34a',
        borderBottom: '2px solid #16a34a',
        paddingBottom: '10px',
      }}
    >
      A site edit failed
    </h1>
    <p>
      An edit to <strong>{projectName}</strong> could not be published.
    </p>
    <p>
      <strong>Reason:</strong> {reason}
    </p>
    <p>
      {isMerged
        ? 'The change is already merged, so the main branch and the live site may differ until a deploy succeeds.'
        : 'The change was not merged, and the live site is unchanged.'}
    </p>
    {pullRequestUrl && (
      <p>
        <a href={pullRequestUrl}>View the pull request</a>
      </p>
    )}
    <p style={{ color: '#666666', fontSize: '12px' }}>Edit {editId}</p>
  </div>
)
