// Server ka inkaar, insani zabaan mein. Jumle wohi jo web app mein hain (web/src/lib/net.ts).
class Failure implements Exception {
  const Failure(this.code, {this.text, this.wait = 0});
  final String code;
  final String? text;
  final int wait; // ms: itni der baad dobara
  bool get offline => code == 'offline';
  @override
  String toString() => text ?? _errors[code] ?? _other;

  factory Failure.from(Map<String, dynamic> data) {
    final code = data['error'] is String ? data['error'] as String : 'server';
    final wait = data['wait'] is num ? (data['wait'] as num).toInt() : 60000;
    final left = data['left'];
    return Failure(code, wait: wait, text: switch (code) {
      'bad_code' => 'That code is not right. ${left is num && left > 0 ? 'You have $left more ${left == 1 ? 'try' : 'tries'}.' : 'Ask for a new one.'}',
      'code_wait' => 'Wait ${(wait / 1000).ceil()} seconds, then ask for a code again.',
      'code_many' => 'Too many codes were asked for. Try again later.',
      'mail_limit' => 'The server cannot send more emails right now. Try again later.',
      'blocked_ip' => 'Logging in from this internet connection is blocked. Try another connection, or ask the people who run this server.',
      'suspended' => 'This account is suspended.${data['why'] is String ? ' Reason: ${data['why']}' : ''} Questions? Ask the people who run this server.',
      _ => null,
    });
  }
}

String errorText(Object e) => e is Failure ? '$e' : _other;
const _other = 'Something went wrong. Please try again.';
const _errors = {
  'bad_invite': 'This invite is not valid or has expired.',
  'bad_username': 'Usernames are 3 to 20 characters: a-z, 0-9 and _',
  'bad_name': 'Enter a name.',
  'bad_who': 'Enter your username or your email address.',
  'bad_password': 'The password is not right.',
  'username_taken': 'That username is already taken.',
  'bad_login': 'Incorrect username or password.',
  'too_big': 'This file is too large.',
  'too_many_pins': 'You can pin up to 3 messages in a chat. Unpin one first.',
  'too_many_edits': 'This message has been edited too many times. Send a new one.',
  'poll_closed': 'This poll has closed.',
  'quota_full': 'Your files use all the space you have on this server. Delete some files you sent.',
  'storage_full': 'The server has no space for more files right now.',
  'stopped': 'Stopped.',
  'too_many': 'Too many attempts. Please try again in a few minutes.',
  'server_full': 'This server is not accepting new accounts right now.',
  'no_user': 'No one was found with that username.',
  'no_chat': 'You can only message people who are your contacts.',
  'no_file': 'This file is no longer on the server.',
  'too_many_contacts': 'The limit of 500 contacts has been reached.',
  'announce_only': 'Only admins can send messages in this group.',
  'not_contact': 'You can only add your own contacts to a group.',
  'not_owner': 'Only an admin of the group can do this.',
  'bad_group_link': 'This group link is not valid or has expired.',
  'group_full': 'This group is full.',
  'too_many_groups': 'You can own up to 50 groups. Delete one first.',
  'wall_full': 'This wall is full. Take something down first.',
  'no_note': 'This is no longer on the wall.',
  'already_open': 'This letter has already opened, so it can no longer be changed.',
  'note_too_long': 'This is too long for the wall. Make it shorter.',
  'bad_time': 'Choose a time that is still ahead.',
  'slow_mode': 'Slow mode is on. Wait a little before sending again.',
  'text_full': 'Your messages use all the space you have on this server. Delete some messages you sent.',
  'bad_email': 'This does not look like an email address.',
  'code_over': 'This code no longer works. Ask for a new one.',
  'mail_failed': 'The email could not be sent. Check the address, or try again later.',
  'offline': 'Cannot reach the server. Check your internet connection.',
  'signed_out': 'You were logged out. Log in again.',
};
