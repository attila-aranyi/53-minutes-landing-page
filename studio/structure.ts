import type {StructureResolver} from 'sanity/structure'
import {EnvelopeIcon} from '@sanity/icons/Envelope'

export const structure: StructureResolver = (S) =>
  S.list()
    .id('__root__')
    .title('Content')
    .items([
      S.listItem().singleton('landingPage'),
      S.listItem().singleton('bookingNotifications'),
      S.divider(),
      S.listItem()
        .id('bookings')
        .title('Booking requests')
        .icon(EnvelopeIcon)
        .child(
          S.documentTypeList('bookingRequest')
            .title('Booking requests')
            .defaultOrdering([{field: 'receivedAt', direction: 'desc'}]),
        ),
    ])
