export const DEMO_WORKSHEET = {
  id: 'demo_mavis_english_01',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  isDemo: true,
  ragVerified: true,
  sourcePreview: {
    type: 'text',
    fileName: 'De_Mau_Tieng_Anh_Giao_Tiep_MavisStudy.docx',
    images: [],
    text: `UNIT 4: DAILY HABITS & SMART TRAVEL (Đề luyện tập mẫu)

Part 1. Fill in the blanks with the most suitable word or verb form:
Every Sunday morning, Minh (1) ______ (usually / go) to a quiet pastel café near West Lake. He loves sitting by the window while sipping warm matcha and (2) ______ (read) short English stories. Last weekend, however, it rained heavily so he (3) ______ (decide) to stay home and bake banana bread instead. His sister said it was the (4) ______ (delicious) cake she had ever tasted!

Part 2. Choose the best answer (A, B, C, or D):
5. If you ______ earlier tomorrow, we won't miss the sunrise train.
A. wake up   B. woke up   C. will wake up   D. waking up

6. "Would you mind ______ the window? It's a bit stuffy in here."
A. to open   B. opening   C. open   D. opened

Part 3. Translate into natural English:
7. "Dù trời mưa khá to, chúng mình vẫn rất hào hứng khám phá khu phố cổ vào tối nay."`,
  },
  worksheet: {
    title: 'Đề Mẫu: Thói Quen Hằng Ngày & Ngữ Pháp Giao Tiếp',
    subject: 'Tiếng Anh',
    word_bank: ['usually goes', 'reading', 'decided', 'most delicious', 'stayed', 'drinking'],
    reading_passage_text: `SLOW SUNDAYS BY WEST LAKE

A. In a fast-paced city like Hanoi, finding a calm weekend routine can make a remarkable difference to your mental energy. Every Sunday morning, Minh usually goes to a quiet pastel café tucked away in a small alley near West Lake. He loves sitting beside the sunlit window while sipping warm matcha and reading short English stories that broaden his perspective.

B. Last weekend, however, an unexpected downpour drenched the entire neighborhood. Rather than venturing out into the heavy rain, Minh decided to stay home and follow a meticulous recipe for homemade banana bread. The cozy aroma filled the kitchen, and his older sister later declared it was the most delicious cake she had ever tasted.

C. Even when plans change abruptly due to weather, maintaining a positive mindset turns ordinary moments into memorable experiences. After all, staying flexible helps us appreciate both lively adventures and peaceful afternoons indoors.`,
    key_vocabulary: [
      {
        term: 'remarkable',
        phonetic: '/rɪˈmɑːr.kə.bəl/',
        part_of_speech: 'Tính từ (adj)',
        meaning_vi: 'đáng chú ý, rõ rệt, ấn tượng',
        example_sentence: 'Finding a calm weekend routine can make a remarkable difference to your mental energy.',
        example_vi: 'Tìm một thói quen cuối tuần êm dịu có thể tạo ra sự khác biệt rõ rệt cho năng lượng tinh thần của bạn.',
      },
      {
        term: 'tucked away',
        phonetic: '/tʌkt əˈweɪ/',
        part_of_speech: 'Cụm tính từ / phân từ',
        meaning_vi: 'nằm ẩn mình, khuất nẻo yên tĩnh',
        example_sentence: 'He visits a quiet pastel café tucked away in a small alley near West Lake.',
        example_vi: 'Cậu ấy ghé một quán cà phê pastel yên tĩnh nằm nép mình trong con ngõ nhỏ gần Hồ Tây.',
      },
      {
        term: 'broaden his perspective',
        phonetic: '/ˈbrɔː.dən hɪz pəˈspek.tɪv/',
        part_of_speech: 'Cụm động từ (collocation)',
        meaning_vi: 'mở rộng góc nhìn / tầm nhìn của cậu ấy',
        example_sentence: 'Reading short English stories helps broaden his perspective every week.',
        example_vi: 'Đọc những truyện ngắn tiếng Anh giúp mở rộng góc nhìn của cậu ấy mỗi tuần.',
      },
      {
        term: 'downpour',
        phonetic: '/ˈdaʊn.pɔːr/',
        part_of_speech: 'Danh từ (n)',
        meaning_vi: 'trận mưa rào như trút nước',
        example_sentence: 'Last weekend, an unexpected downpour drenched the entire neighborhood.',
        example_vi: 'Cuối tuần trước, một trận mưa như trút bất ngờ làm ướt sũng cả khu phố.',
      },
      {
        term: 'venturing out',
        phonetic: '/ˈven.tʃər.ɪŋ aʊt/',
        part_of_speech: 'Cụm động từ (phr. v)',
        meaning_vi: 'mạo hiểm đi ra ngoài (khi thời tiết xấu)',
        example_sentence: 'Rather than venturing out into the heavy rain, Minh decided to stay home.',
        example_vi: 'Thay vì mạo hiểm đi ra ngoài giữa cơn mưa lớn, Minh quyết định ở nhà.',
      },
      {
        term: 'meticulous',
        phonetic: '/məˈtɪk.jə.ləs/',
        part_of_speech: 'Tính từ (adj)',
        meaning_vi: 'tỉ mỉ, cẩn thận từng chi tiết nhỏ',
        example_sentence: 'He followed a meticulous recipe for homemade banana bread.',
        example_vi: 'Cậu ấy làm theo một công thức cực kỳ tỉ mỉ cho món bánh chuối nướng tại nhà.',
      },
    ],
    sections: [
      {
        section_id: 'sec_1',
        instruction:
          'Phần 1: Chọn từ trong Hộp từ vựng cho sẵn (hoặc gõ trực tiếp) để điền vào các ô trống trên đoạn văn bên dưới.',
        exercise_type: 'fill_in_blanks',
        word_bank: ['usually goes', 'reading', 'decided', 'most delicious', 'stayed', 'drinking'],
        passage_or_content:
          'Every Sunday morning, Minh {{blank_1}} (usually / go) to a quiet pastel café near West Lake. He loves sitting by the window while sipping warm matcha and {{blank_2}} (read) short English stories. Last weekend, however, it rained heavily so he {{blank_3}} (decide) to stay home and bake banana bread instead. His sister said it was the {{blank_4}} (delicious) cake she had ever tasted!',
        passage_translation_vi:
          'Mỗi sáng Chủ nhật, Minh **thường xuyên đi** (usually goes) tới một quán cà phê màu pastel yên tĩnh gần Hồ Tây. Cậu ấy thích ngồi cạnh khung cửa sổ vừa nhâm nhi ly matcha ấm nóng vừa **đọc** (reading) những truyện ngắn tiếng Anh. Tuy nhiên, cuối tuần trước trời mưa rất to nên cậu **đã quyết định** (decided) ở nhà tự nướng bánh chuối thay vào đó. Chị gái cậu khen rằng đó là chiếc bánh **ngon nhất** (most delicious) mà chị từng được nếm thử!',
        items: [
          {
            item_id: 'blank_1',
            question_text: 'Every Sunday morning, Minh ______ (usually / go) to a quiet pastel café.',
            options: [],
            correct_answer: 'usually goes',
            acceptable_variants: ['goes'],
            hints: [
              'Thì hiện tại đơn với thói quen "Every Sunday morning", trạng từ tần suất đứng trước động từ thường.',
              'Bắt đầu bằng "u... g...", ngôi thứ 3 số ít nên "go" thêm "-es" (nghĩa là thường xuyên đi).',
            ],
            explanation_vi:
              'Dấu hiệu thói quen "Every Sunday morning" chia thì Hiện tại đơn; chủ ngữ "Minh" ngôi 3 số ít → "usually goes".',
            context_en:
              'Every Sunday morning, Minh **usually goes** to a quiet pastel café near West Lake.',
            context_vi:
              'Mỗi sáng Chủ nhật, Minh thường xuyên đi tới một quán cà phê màu pastel yên tĩnh gần Hồ Tây.',
            analysis:
              'Cụm trạng ngữ chỉ tần suất "Every Sunday morning" báo hiệu một thói quen lặp lại đều đặn nên bắt buộc chia thì Hiện tại đơn. Vị trí cần điền đứng ngay sau chủ ngữ ngôi thứ 3 số ít "Minh", do đó trạng từ tần suất "usually" đứng trước động từ thường và "go" chia thành "goes" → "usually goes".',
          },
          {
            item_id: 'blank_2',
            question_text: '...while sipping warm matcha and ______ (read) short English stories.',
            options: [],
            correct_answer: 'reading',
            acceptable_variants: [],
            hints: [
              'Cấu trúc song song với liên từ "and": phía trước là "sipping" (V-ing).',
              'Bắt đầu bằng chữ "r...", thêm đuôi "-ing" (nghĩa là đang đọc).',
            ],
            explanation_vi:
              'Liên từ "and" nối hai hành động song song sau "while": "sipping" và "reading" (cùng dạng V-ing).',
            context_en:
              'He loves sitting by the window while sipping warm matcha and **reading** short English stories.',
            context_vi:
              'Cậu ấy thích ngồi cạnh khung cửa sổ vừa nhâm nhi matcha ấm nóng vừa đọc truyện ngắn tiếng Anh.',
            analysis:
              'Chú ý liên từ đẳng lập "and" nối hai hành động diễn ra song song sau liên từ "while". Phía trước "and" là phân từ hiện tại "sipping" (V-ing), nên theo quy tắc cấu trúc song song (parallel structure), động từ "read" phía sau cũng phải ở dạng V-ing → "reading".',
          },
          {
            item_id: 'blank_3',
            question_text: 'Last weekend, however, it rained heavily so he ______ (decide) to stay home.',
            options: [],
            correct_answer: 'decided',
            acceptable_variants: [],
            hints: [
              'Dấu hiệu thời gian "Last weekend" và từ nối tương phản "however" → chia thì Quá khứ đơn.',
              'Bắt đầu bằng "d...", động từ có quy tắc thêm "-d" (nghĩa là đã quyết định).',
            ],
            explanation_vi:
              'Từ nối tương phản "however" chuyển từ thói quen sang sự việc "Last weekend" (quá khứ đơn) → "decided".',
            context_en:
              'Last weekend, however, it rained heavily so he **decided** to stay home and bake banana bread instead.',
            context_vi:
              'Tuy nhiên, cuối tuần trước trời mưa rất to nên cậu đã quyết định ở nhà tự nướng bánh chuối thay vào đó.',
            analysis:
              'Từ nối tương phản "however" (tuy nhiên) cùng mốc thời gian "Last weekend" chuyển mạch câu từ thói quen sang ngoại lệ đã xảy ra trong quá khứ (song song với động từ "rained" và kết quả nối bằng "so"). Cần điền động từ chia thì Quá khứ đơn; "decide" là động từ có quy tắc kết thúc bằng "-e" nên thêm "-d" → "decided".',
          },
          {
            item_id: 'blank_4',
            question_text: 'His sister said it was the ______ (delicious) cake she had ever tasted!',
            options: [],
            correct_answer: 'most delicious',
            acceptable_variants: [],
            hints: [
              'Có chữ "the" phía trước và "...she had ever tasted" → So sánh nhất với tính từ dài.',
              'Bắt đầu bằng "m... d..." (nghĩa là ngon nhất).',
            ],
            explanation_vi:
              '"Delicious" là tính từ dài 3 âm tiết ở dạng so sánh nhất đi với "the ... ever tasted" → "most delicious".',
            context_en:
              'His sister said it was the **most delicious** cake she had ever tasted!',
            context_vi:
              'Chị gái cậu nói rằng đó là chiếc bánh ngon nhất mà chị từng được nếm thử!',
            analysis:
              'Hai dấu hiệu kinh điển của cấu trúc so sánh nhất xuất hiện cùng lúc: mạo từ "the" ngay trước chỗ trống và mệnh đề hoàn thành "...she had ever tasted" (từng nếm thử). Vì "delicious" là tính từ dài (3 âm tiết) bổ nghĩa cho danh từ "cake", ta thêm "most" phía trước → "most delicious".',
          },
        ],
      },
      {
        section_id: 'sec_2',
        instruction:
          'Phần 2: Chọn đáp án đúng nhất (A, B, C hoặc D). Mẹo nhỏ: nhấn phím 1–4 trên bàn phím để chọn cực nhanh!',
        exercise_type: 'multiple_choice',
        passage_or_content: '',
        passage_translation_vi: '',
        items: [
          {
            item_id: 'mc_1',
            question_text: "If you ______ earlier tomorrow, we won't miss the sunrise train.",
            options: ['wake up', 'woke up', 'will wake up', 'waking up'],
            correct_answer: 'wake up',
            acceptable_variants: ['A'],
            hints: [
              'Đây là câu điều kiện loại 1 diễn tả việc có thể xảy ra ở tương lai (mệnh đề chính dùng "won\'t").',
              'Mệnh đề "If" trong câu điều kiện loại 1 luôn chia thì Hiện tại đơn, không dùng "will".',
            ],
            explanation_vi:
              'Câu điều kiện loại 1: mệnh đề "If" luôn chia Hiện tại đơn dù có "tomorrow" → "wake up".',
            context_en: "If you **wake up** earlier tomorrow, we won't miss the sunrise train.",
            context_vi:
              'Nếu ngày mai bạn dậy sớm hơn, chúng mình sẽ không bị lỡ chuyến tàu ngắm bình minh đâu.',
            analysis:
              'Mệnh đề chính dùng "won\'t miss" (will not + V) kết hợp trạng từ tương lai "tomorrow" xác định đây là Câu điều kiện loại 1 (điều kiện có thật ở tương lai). Rất nhiều bạn hay bị bẫy chữ "tomorrow" mà chọn "will wake up", nhưng sau "If" luôn chia Hiện tại đơn với chủ ngữ "you" → "wake up".',
          },
          {
            item_id: 'mc_2',
            question_text: '"Would you mind ______ the window? It\'s a bit stuffy in here."',
            options: ['to open', 'opening', 'open', 'opened'],
            correct_answer: 'opening',
            acceptable_variants: ['B'],
            hints: [
              'Nhớ lại cụm lịch sự "Would you mind + ...?" khi nhờ vả ai đó làm gì.',
              'Sau "mind" luôn là dạng động từ thêm đuôi "-ing".',
            ],
            explanation_vi:
              'Cấu trúc nhờ vả lịch sự "Would you mind + V-ing?" → đáp án chuẩn là "opening".',
            context_en: '"Would you mind **opening** the window? It\'s a bit stuffy in here."',
            context_vi: '"Bạn có phiền mở giúp mình cửa sổ không? Trong này hơi bí một chút."',
            analysis:
              'Ngữ cảnh câu sau "It\'s a bit stuffy in here" (trong này hơi bí) khẳng định câu trước là lời nhờ vả lịch sự. Theo cấu trúc cố định "Would / Do you mind + V-ing?", vị trí cần điền bắt buộc là danh động từ (gerund) → "opening".',
          },
        ],
      },
      {
        section_id: 'sec_3',
        instruction:
          'Phần 3: Dịch câu sau sang tiếng Anh tự nhiên (Mavis AI sẽ chấm điểm sắc thái 0–10 và gợi ý cách nói chuẩn bản xứ!).',
        exercise_type: 'translation',
        passage_or_content: '',
        passage_translation_vi: '',
        items: [
          {
            item_id: 'trans_1',
            question_text:
              'Dù trời mưa khá to, chúng mình vẫn rất hào hứng khám phá khu phố cổ vào tối nay.',
            options: [],
            correct_answer:
              'Even though it is raining quite heavily, we are still very excited to explore the old quarter tonight.',
            acceptable_variants: [
              'Although it is raining heavily, we are still excited about exploring the old town tonight.',
            ],
            hints: [
              'Dùng liên từ nhượng bộ "Although / Even though" (Dù...) + mệnh đề, không dùng cùng với "but".',
              'Cụm "hào hứng làm gì": "excited to + V" hoặc "excited about + V-ing"; "khu phố cổ": "the old quarter / old town".',
            ],
            explanation_vi:
              'Dùng "Even though / Although + mệnh đề, S + still + V" (không thêm "but" ở vế sau).',
            context_en:
              '**Even though it is raining quite heavily, we are still very excited to explore the old quarter tonight.**',
            context_vi:
              'Dù trời mưa khá to, chúng mình vẫn rất hào hứng khám phá khu phố cổ vào tối nay.',
            analysis:
              'Từ nối nhượng bộ "Dù... vẫn..." tương ứng cấu trúc "Even though / Although + S + V, S + still + V" (lưu ý tuyệt đối không ghép thêm "but" vào vế sau như thói quen dịch từng chữ từ tiếng Việt). Cụm "rất hào hứng" có thể dùng "very excited to explore" hoặc tự nhiên hơn là "super excited about exploring".',
          },
        ],
      },
    ],
  },
  userAnswers: {},
  hintLevels: {},
  assistedItems: {},
  gradedResult: null,
};
