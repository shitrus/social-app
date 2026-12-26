import {HELP_DESK_URL} from '#/lib/constants'

export enum SupportCode {
  AA_DID = 'AA_DID',
  AA_BIRTHDATE = 'AA_BIRTHDATE',
}

/** Upstream fills in a form at Bluesky's help desk. This app has none. */
export function useCreateSupportLink() {
  return (_request: {code: SupportCode; email?: string}) => HELP_DESK_URL
}
