export const DEMO_WORKSHEET = {
  id: 'demo_mavis_english_01',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  isDemo: true,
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
    sections: [
      {
        section_id: 'sec_1',
        instruction:
          'Phần 1: Điền dạng đúng của từ trong ngoặc trực tiếp vào các ô trống trên đoạn văn bên dưới.',
        exercise_type: 'fill_in_blanks',
        passage_or_content:
          'Every Sunday morning, Minh {{blank_1}} (usually / go) to a quiet pastel café near West Lake. He loves sitting by the window while sipping warm matcha and {{blank_2}} (read) short English stories. Last weekend, however, it rained heavily so he {{blank_3}} (decide) to stay home and bake banana bread instead. His sister said it was the {{blank_4}} (delicious) cake she had ever tasted!',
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
              'Câu có dấu hiệu "Every Sunday morning" (mỗi sáng Chủ nhật) nên chia thì Hiện tại đơn. Chủ ngữ "Minh" là ngôi thứ 3 số ít nên "go" thành "goes", còn trạng từ "usually" đứng ngay trước động từ thường → "usually goes".',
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
              'Liên từ "and" nối hai hành động song song nhau sau "while": "sipping" (nhâm nhi) và "reading" (đọc sách), vì vậy cả hai đều dùng dạng V-ing.',
          },
          {
            item_id: 'blank_3',
            question_text: 'Last weekend, however, it rained heavily so he ______ (decide) to stay home.',
            options: [],
            correct_answer: 'decided',
            acceptable_variants: [],
            hints: [
              'Dấu hiệu thời gian "Last weekend" (cuối tuần trước) → chia thì Quá khứ đơn.',
              'Bắt đầu bằng "d...", động từ có quy tắc thêm "-d" (nghĩa là đã quyết định).',
            ],
            explanation_vi:
              'Có "Last weekend" và động từ "rained" đi cùng nên toàn bộ sự việc diễn ra trong quá khứ. Động từ "decide" có quy tắc, đã có chữ "e" ở cuối nên chỉ cần thêm "-d" → "decided".',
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
              '"Delicious" là tính từ dài (3 âm tiết), khi dùng ở cấu trúc so sánh nhất với "the ... ever tasted" ta đặt "most" phía trước → "most delicious".',
          },
        ],
      },
      {
        section_id: 'sec_2',
        instruction:
          'Phần 2: Chọn đáp án đúng nhất (A, B, C hoặc D). Mẹo nhỏ: nhấn phím 1–4 trên bàn phím để chọn cực nhanh!',
        exercise_type: 'multiple_choice',
        passage_or_content: '',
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
              'Trong câu điều kiện loại 1 (If + Hiện tại đơn, S + will/won\'t + V), mệnh đề có "If" luôn dùng thì Hiện tại đơn dù nói về "tomorrow". Chủ ngữ "you" đi với động từ nguyên mẫu "wake up".',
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
              'Cấu trúc nhờ vả lịch sự "Would you mind + V-ing?" có nghĩa là "Bạn có phiền làm gì đó giúp mình không?". Vì thế đáp án chuẩn là "opening".',
          },
        ],
      },
      {
        section_id: 'sec_3',
        instruction:
          'Phần 3: Dịch câu sau sang tiếng Anh tự nhiên (nếu đã nhập Gemini API Key, Mavis sẽ chấm điểm sắc thái 0–10 và gợi ý cách nói chuẩn bản xứ!).',
        exercise_type: 'translation',
        passage_or_content: '',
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
              'Khi diễn đạt "Dù... vẫn...", tiếng Anh dùng "Although / Even though + S + V, S + still + V" (tuyệt đối không thêm "but" ở vế sau nhé!). Cách nói tự nhiên kiểu bản xứ cũng có thể là: "Despite the heavy rain, we\'re still super excited to explore the Old Quarter tonight."',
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
