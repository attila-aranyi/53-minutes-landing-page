import {defineArrayMember, defineField, defineType} from 'sanity'
import {BellIcon} from '@sanity/icons/Bell'

export const bookingNotifications = defineType({
  name: 'bookingNotifications',
  title: 'Booking notifications',
  type: 'document',
  icon: BellIcon,
  description: 'Who is told when someone books the two-day visit. Changes take effect when you press Publish.',
  fields: [
    defineField({
      name: 'enabled',
      title: 'Send email notifications',
      type: 'boolean',
      initialValue: true,
    }),
    defineField({
      name: 'recipients',
      title: 'Send to',
      description: 'One address per line. If this is empty, the site falls back to the BOOKING_NOTIFY_TO setting in Vercel, if any.',
      type: 'array',
      of: [defineArrayMember({type: 'string', validation: (r) => r.email()})],
      validation: (r) => r.unique().max(10),
      hidden: ({document}) => document?.enabled === false,
    }),
    defineField({
      name: 'subjectPrefix',
      title: 'Email subject starts with',
      type: 'string',
      initialValue: 'Visit request',
      validation: (r) => r.max(60),
    }),
    defineField({
      name: 'replyToVisitor',
      title: 'Reply goes straight to the visitor',
      description: 'Pressing Reply in your mail app answers the person who booked.',
      type: 'boolean',
      initialValue: true,
    }),
    defineField({
      name: 'storeInSanity',
      title: 'Also keep each request under “Booking requests”',
      description: 'A backup if an email goes missing. Requests are private: they can only be read when signed in.',
      type: 'boolean',
      initialValue: true,
    }),
  ],
  preview: {
    select: {enabled: 'enabled', recipients: 'recipients'},
    prepare: ({enabled, recipients}) => ({
      title: 'Booking notifications',
      subtitle: enabled === false ? 'Off' : recipients?.length ? recipients.join(', ') : 'No recipients yet',
    }),
  },
})
