import * as React from 'react'

import { BRAND_NAME } from '@/constants'

export type ProjectRequestClaimEmailProps = {
  projectName: string
  contactEmail: string
  claimUrl: string
}

export const ProjectRequestClaimEmail = ({
  projectName,
  contactEmail,
  claimUrl,
}: ProjectRequestClaimEmailProps): React.ReactElement => (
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
      Your project request is ready
    </h1>
    <p>Hi,</p>
    <p>
      {BRAND_NAME} set up a project request for <strong>{projectName}</strong>{' '}
      on your behalf. Add it to your account to review the details and follow
      its progress.
    </p>

    <p style={{ textAlign: 'center', margin: '30px 0' }}>
      <a
        href={claimUrl}
        style={{
          backgroundColor: '#16a34a',
          color: '#ffffff',
          padding: '12px 28px',
          borderRadius: '5px',
          textDecoration: 'none',
          fontWeight: 'bold',
        }}
      >
        View Project Request
      </a>
    </p>

    <p style={{ color: '#666666', fontSize: '14px' }}>
      Sign in or create an account with <strong>{contactEmail}</strong> so the
      request can be matched to you.
    </p>
    <p style={{ color: '#666666', fontSize: '12px' }}>
      If the button does not work, copy this link into your browser:
      <br />
      {claimUrl}
    </p>
  </div>
)
