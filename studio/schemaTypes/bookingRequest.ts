import {defineField, defineType} from 'sanity'
import {EnvelopeIcon} from '@sanity/icons/Envelope'

const ro = (name: string, title: string, type = 'string') => defineField({name, title, type, readOnly: true})

export const bookingRequest = defineType({
  name: 'bookingRequest',
  title: 'Booking request',
  type: 'document',
  icon: EnvelopeIcon,
  fields: [
    defineField({
      name: 'status',
      type: 'string',
      options: {
        list: [
          {title: 'New', value: 'new'},
          {title: 'Contacted', value: 'contacted'},
          {title: 'Visit booked', value: 'booked'},
          {title: 'Closed', value: 'closed'},
        ],
        layout: 'radio',
      },
      initialValue: 'new',
    }),
    defineField({name: 'notes', title: 'Internal notes', type: 'text', rows: 3}),
    ro('name', 'Name'),
    ro('email', 'Email'),
    ro('company', 'Company'),
    ro('phone', 'Phone'),
    defineField({name: 'message', title: 'Which work takes the hours?', type: 'text', readOnly: true}),
    ro('receivedAt', 'Received', 'datetime'),
    defineField({name: 'notifiedTo', title: 'Notification sent to', type: 'array', of: [{type: 'string'}], readOnly: true}),
  ],
  orderings: [{title: 'Newest first', name: 'receivedDesc', by: [{field: 'receivedAt', direction: 'desc'}]}],
  preview: {
    select: {company: 'company', name: 'name', status: 'status', receivedAt: 'receivedAt'},
    prepare: ({company, name, status, receivedAt}) => ({
      title: `${company || '—'} · ${name || ''}`,
      subtitle: `${status || 'new'} · ${receivedAt ? new Date(receivedAt).toLocaleString() : ''}`,
    }),
  },
})
