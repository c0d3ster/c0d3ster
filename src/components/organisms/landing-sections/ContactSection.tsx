'use client'

import type { ContactMethod } from '@/components/molecules'

import {
  ExpandingUnderline,
  ScrollFade,
  SectionWrapper,
} from '@/components/atoms'
import {
  AnimatedHeading,
  ContactForm,
  ContactMethodCard,
  StatusBar,
} from '@/components/molecules'
import {
  GITHUB_URL,
  GITHUB_USERNAME,
  LINKEDIN_URL,
  LINKEDIN_USERNAME,
  SUPPORT_EMAIL,
} from '@/constants'

export const ContactSection = () => {
  const contactMethods: ContactMethod[] = [
    {
      title: 'EMAIL',
      value: SUPPORT_EMAIL,
      icon: '📧',
      link: `mailto:${SUPPORT_EMAIL}`,
    },
    {
      title: 'GITHUB',
      value: `github.com/${GITHUB_USERNAME}`,
      icon: '💻',
      link: GITHUB_URL,
    },
    {
      title: 'LINKEDIN',
      value: `linkedin.com/in/${LINKEDIN_USERNAME}`,
      icon: '🔗',
      link: LINKEDIN_URL,
    },
  ]

  return (
    <SectionWrapper id='contact'>
      {/* Section Header */}
      <ScrollFade>
        <div className='mt-12 mb-16 text-center'>
          <AnimatedHeading
            text='CONTACT'
            level='h2'
            variant='section'
            className='mb-4'
          />
          <ExpandingUnderline />
          <p className='mt-6 font-mono text-lg text-green-300 opacity-80'>
            READY TO START YOUR PROJECT?
          </p>
        </div>
      </ScrollFade>

      {/* Contact Methods */}
      <div className='mb-12 grid gap-16 md:grid-cols-3'>
        {contactMethods.map((method) => (
          <ScrollFade key={method.title}>
            <ContactMethodCard method={method} />
          </ScrollFade>
        ))}
      </div>

      {/* Contact Form */}
      <div className='relative z-20 mx-auto mt-8 max-w-2xl'>
        <ContactForm />
      </div>

      {/* Additional Matrix-style info */}
      <StatusBar
        lines={[
          'RESPONSE TIME: < 24 HOURS',
          'AVAILABILITY: OPEN FOR PROJECTS',
          'COMMUNICATION: SECURE & CONFIDENTIAL',
        ]}
      />
    </SectionWrapper>
  )
}
