// Apna character: har hissa bas aik number. Web ki lib/look.ts wala hi hisaab, taake sab ke phone par aik shakhs ka wohi chehra ho.
/// Har hisse ke naam, web ki tarteeb mein.
const lookParts = {
  'eyes': ['Dots', 'Wide', 'Tall', 'Glasses', 'Happy', 'Wink', 'Stars', 'Shades'],
  'mouth': ['Smile', 'Laugh', 'Surprised', 'Tooth', 'Smirk', 'Tongue out', 'Cat', 'Moustache'],
  'mark': ['None', 'Eyebrows', 'Rosy cheeks', 'Jewels', 'Freckles'],
  'hat': ['None', 'Cap', 'Woolly hat', 'Pakol', 'Headscarf', 'Crown', 'Party hat', 'Flowers', 'Headphones', 'Graduation cap'],
};
const lookColours = ['Coral', 'Orange', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Sky'];

int hue(String text) => text.runes.fold(7, (n, c) => (n * 31 + c) & 0xffffffff) % 8;

int _mix(String text) {
  var n = 2166136261;
  for (final c in text.runes) { n = ((n ^ c) * 16777619) & 0xffffffff; }
  return n ^ (n >> 13);
}

class Look {
  const Look({this.eyes = 0, this.mouth = 0, this.mark = 0, this.hat = 0, this.colour});
  final int eyes, mouth, mark, hat;
  final int? colour; // null: username wala rang

  factory Look._from(int n) => Look(eyes: const [0, 0, 1, 1, 1, 2, 2, 3][n % 8], mouth: (n >> 4) % 5, mark: (n >> 9) % 4);
  /// Paidaishi chehra.
  factory Look.born(String seed) => Look._from(_mix(seed));
  static List<Look> trio(String seed) { final n = _mix(seed); return [Look._from(n >> 3), Look._from(n >> 7), Look._from(n)]; }

  /// Doosre ke bheje hue par bharosa nahi: anjaan hissa apni pehli shakal ban jata hai.
  static Look? read(Object? v) {
    if (v is! Map) return null;
    int part(String name, int count) { final n = v[name]; return n is int && n >= 0 && n < count ? n : 0; }
    final c = v['colour'];
    return Look(eyes: part('eyes', 8), mouth: part('mouth', 8), mark: part('mark', 5), hat: part('hat', 10), colour: c is int && c >= 0 && c < 8 ? c : null);
  }

  Map<String, dynamic> toJson() => {'eyes': eyes, 'mouth': mouth, 'mark': mark, 'hat': hat, 'colour': colour};
  Look but({int? eyes, int? mouth, int? mark, int? hat, int? colour}) => Look(eyes: eyes ?? this.eyes, mouth: mouth ?? this.mouth, mark: mark ?? this.mark, hat: hat ?? this.hat, colour: colour ?? this.colour);

  @override
  bool operator ==(Object other) => other is Look && other.eyes == eyes && other.mouth == mouth && other.mark == mark && other.hat == hat && other.colour == colour;
  @override
  int get hashCode => Object.hash(eyes, mouth, mark, hat, colour);
}
