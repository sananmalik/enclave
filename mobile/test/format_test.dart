// Waqt, tareekh aur likhai ki shakal.
import 'package:enclave/state/format.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('sirf emoji wala message bara dikhta hai', () {
    for (final yes in ['❤️', '😂😂😂', '👍🏽', '🇵🇰', '👨‍👩‍👧', '🙏']) { expect(isBigEmoji(yes), isTrue, reason: yes); }
    for (final no in ['', '5', '#', 'ok 👍', '😂😂😂😂', '123', '👍 👍 chalo']) { expect(isBigEmoji(no), isFalse, reason: no); }
  });

  test('urdu daayein se, angrezi baayein se', () {
    expect([isRtl('سلام'), isRtl('👋 سلام'), isRtl('Salam سلام'), isRtl('123')], [true, true, false, false]);
  });

  test('list aur chat ki tareekh', () {
    final now = DateTime(2026, 3, 1, 0, 20);
    int at(int d, int h, [int m = 5]) => DateTime(2026, 3, d, h, m).millisecondsSinceEpoch;
    expect(shortWhen(at(1, 0), now), '00:05');
    expect(shortWhen(at(0, 23), now), 'Yesterday'); // mahina badal gaya, bees minute guzre
    expect(dayName(at(0, 23), now), 'Yesterday');
    expect(shortWhen(at(-3, 9), now), 'Wednesday');
    expect(shortWhen(DateTime(2025, 12, 31, 9).millisecondsSinceEpoch, now), '31 Dec 2025');
    expect(lastSeen(at(0, 23, 55), now), 'Last seen 25 min ago');
  });

  test('nishan hat jate hain, chhupi baat chhupi rehti hai', () {
    expect(plain('*mota* aur _tircha_, 2*3*4, ||raaz||'), 'mota aur tircha, 2*3*4, ▒▒▒');
    expect([spoken(5), spoken(65), spoken(3725)], ['0:05', '1:05', '1:02:05']);
    expect(codeFrom(' https://enclaveweb.app/?invite=abc '), 'abc');
  });
}
