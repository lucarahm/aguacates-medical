import './dash-backdrop.css';

// Glossy low-poly red shapes behind the dashboard windows, so the frosted glass has something to blur.
export const DashBackdrop = () => (
  <div className='dash-bg' aria-hidden='true'>
    <svg className='dash-bg__svg' viewBox='0 0 1440 900' preserveAspectRatio='xMidYMid slice'>
      <defs>
        <linearGradient id='bg-sheen' x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stopColor='#fff' stopOpacity='0.8' />
          <stop offset='1' stopColor='#fff' stopOpacity='0' />
        </linearGradient>
        <filter id='bg-gloss' x='-10%' y='-10%' width='120%' height='120%'>
          <feGaussianBlur in='SourceAlpha' stdDeviation='3' result='b' />
          <feSpecularLighting in='b' surfaceScale='5' specularConstant='0.9' specularExponent='40' lightingColor='#fff' result='s'>
            <fePointLight x='200' y='-200' z='600' />
          </feSpecularLighting>
          <feComposite in='s' in2='SourceAlpha' operator='in' result='si' />
          <feComposite in='SourceGraphic' in2='si' operator='arithmetic' k2='1' k3='0.3' />
        </filter>
        <filter id='bg-blur' x='-50%' y='-50%' width='200%' height='200%'>
          <feGaussianBlur stdDeviation='60' />
        </filter>
      </defs>
      <circle cx='1300' cy='880' r='300' fill='#e83c2e' opacity='0.22' filter='url(#bg-blur)' />
      <circle cx='60' cy='900' r='220' fill='#e83c2e' opacity='0.14' filter='url(#bg-blur)' />
      <circle cx='700' cy='40' r='260' fill='#ffffff' opacity='0.9' filter='url(#bg-blur)' />
      <g filter='url(#bg-gloss)'>
        <polygon points='1359,834 1486,908 1355,978' fill='#cf2f23' />
        <polygon points='1359,834 1355,978 1248,874' fill='#d83427' />
        <polygon points='1359,834 1248,874 1313,741' fill='#f04436' />
        <polygon points='1359,834 1313,741 1460,761' fill='#e83c2e' />
        <polygon points='1359,834 1460,761 1486,908' fill='#d83427' />
        <polygon points='1486,908 1355,978 1565,1040' fill='#b5251b' />
        <polygon points='1486,908 1628,912 1603,772' fill='#bf291e' />
        <polygon points='1486,908 1628,912 1565,1040' fill='#a92118' />
        <polygon points='1355,978 1565,1040 1440,1107' fill='#a92118' />
        <polygon points='1355,978 1248,874 1299,1087' fill='#cf2f23' />
        <polygon points='1355,978 1440,1107 1565,1040' fill='#a92118' />
        <polygon points='1355,978 1440,1107 1299,1087' fill='#b5251b' />
        <polygon points='1248,874 1299,1087 1197,988' fill='#d83427' />
        <polygon points='1248,874 1313,741 1172,848' fill='#f04436' />
        <polygon points='1248,874 1197,988 1299,1087' fill='#d83427' />
        <polygon points='1248,874 1197,988 1172,848' fill='#e83c2e' />
        <polygon points='1313,741 1172,848 1235,720' fill='#ff5446' />
        <polygon points='1313,741 1460,761 1360,653' fill='#f04436' />
        <polygon points='1313,741 1235,720 1172,848' fill='#ff5446' />
        <polygon points='1313,741 1235,720 1360,653' fill='#ff5446' />
        <polygon points='1460,761 1360,653 1501,673' fill='#f04436' />
        <polygon points='1460,761 1486,908 1603,772' fill='#cf2f23' />
        <polygon points='1460,761 1501,673 1360,653' fill='#f04436' />
        <polygon points='1460,761 1501,673 1603,772' fill='#d83427' />
        <polygon points='1486,908 1603,772 1628,912' fill='#bf291e' />
      </g>
      <polygon points='1278,776 1370,708 1313,846' fill='url(#bg-sheen)' />
      <g filter='url(#bg-gloss)'>
        <polygon points='318,105 357,115 328,145' fill='#cf2f23' />
        <polygon points='318,105 328,145 291,127' fill='#d83427' />
        <polygon points='318,105 291,127 297,86' fill='#e83c2e' />
        <polygon points='318,105 297,86 338,79' fill='#f04436' />
        <polygon points='318,105 338,79 357,115' fill='#d83427' />
        <polygon points='357,115 328,145 388,146' fill='#b5251b' />
        <polygon points='357,115 393,107 374,72' fill='#cf2f23' />
        <polygon points='357,115 393,107 388,146' fill='#b5251b' />
        <polygon points='328,145 388,146 360,175' fill='#a92118' />
        <polygon points='328,145 291,127 321,181' fill='#bf291e' />
        <polygon points='328,145 360,175 388,146' fill='#a92118' />
        <polygon points='328,145 360,175 321,181' fill='#a92118' />
        <polygon points='291,127 321,181 286,164' fill='#cf2f23' />
        <polygon points='291,127 297,86 267,129' fill='#f04436' />
        <polygon points='291,127 286,164 321,181' fill='#cf2f23' />
        <polygon points='291,127 286,164 267,129' fill='#d83427' />
        <polygon points='297,86 267,129 272,90' fill='#ff5446' />
        <polygon points='297,86 338,79 300,61' fill='#ff5446' />
        <polygon points='297,86 272,90 267,129' fill='#ff5446' />
        <polygon points='297,86 272,90 300,61' fill='#ff5446' />
        <polygon points='338,79 300,61 339,55' fill='#ff5446' />
        <polygon points='338,79 357,115 374,72' fill='#d83427' />
        <polygon points='338,79 339,55 300,61' fill='#ff5446' />
        <polygon points='338,79 339,55 374,72' fill='#e83c2e' />
        <polygon points='357,115 374,72 393,107' fill='#cf2f23' />
      </g>
      <polygon points='296,89 322,70 306,108' fill='url(#bg-sheen)' />
      <g filter='url(#bg-gloss)'>
        <polygon points='774,119 796,138 768,146' fill='#cf2f23' />
        <polygon points='774,119 768,146 751,122' fill='#d83427' />
        <polygon points='774,119 751,122 770,98' fill='#f04436' />
        <polygon points='774,119 770,98 797,108' fill='#e83c2e' />
        <polygon points='774,119 797,108 796,138' fill='#d83427' />
        <polygon points='796,138 768,146 808,166' fill='#b5251b' />
        <polygon points='796,138 825,144 826,115' fill='#b5251b' />
        <polygon points='796,138 825,144 808,166' fill='#a92118' />
        <polygon points='768,146 808,166 780,174' fill='#b5251b' />
        <polygon points='768,146 751,122 754,164' fill='#d83427' />
        <polygon points='768,146 780,174 808,166' fill='#b5251b' />
        <polygon points='768,146 780,174 754,164' fill='#bf291e' />
        <polygon points='751,122 754,164 738,141' fill='#d83427' />
        <polygon points='751,122 770,98 739,112' fill='#ff5446' />
        <polygon points='751,122 738,141 754,164' fill='#d83427' />
        <polygon points='751,122 738,141 739,112' fill='#f04436' />
        <polygon points='770,98 739,112 756,90' fill='#ff5446' />
        <polygon points='770,98 797,108 784,82' fill='#f04436' />
        <polygon points='770,98 756,90 739,112' fill='#ff5446' />
        <polygon points='770,98 756,90 784,82' fill='#ff5446' />
        <polygon points='797,108 784,82 810,92' fill='#e83c2e' />
        <polygon points='797,108 796,138 826,115' fill='#cf2f23' />
        <polygon points='797,108 810,92 784,82' fill='#e83c2e' />
        <polygon points='797,108 810,92 826,115' fill='#d83427' />
        <polygon points='796,138 826,115 825,144' fill='#b5251b' />
      </g>
      <polygon points='758,107 776,94 765,121' fill='url(#bg-sheen)' />
      <g filter='url(#bg-gloss)'>
        <polygon points='-37,870 50,907 -28,964' fill='#cf2f23' />
        <polygon points='-37,870 -28,964 -106,907' fill='#d83427' />
        <polygon points='-37,870 -106,907 -76,815' fill='#e83c2e' />
        <polygon points='-37,870 -76,815 20,815' fill='#e83c2e' />
        <polygon points='-37,870 20,815 50,907' fill='#d83427' />
        <polygon points='50,907 -28,964 111,988' fill='#b5251b' />
        <polygon points='50,907 140,900 111,812' fill='#bf291e' />
        <polygon points='50,907 140,900 111,988' fill='#b5251b' />
        <polygon points='-28,964 111,988 36,1043' fill='#a92118' />
        <polygon points='-28,964 -106,907 -56,1043' fill='#cf2f23' />
        <polygon points='-28,964 36,1043 111,988' fill='#a92118' />
        <polygon points='-28,964 36,1043 -56,1043' fill='#b5251b' />
        <polygon points='-106,907 -56,1043 -131,988' fill='#cf2f23' />
        <polygon points='-106,907 -76,815 -160,900' fill='#f04436' />
        <polygon points='-106,907 -131,988 -56,1043' fill='#cf2f23' />
        <polygon points='-106,907 -131,988 -160,900' fill='#e83c2e' />
        <polygon points='-76,815 -160,900 -131,812' fill='#ff5446' />
        <polygon points='-76,815 20,815 -56,757' fill='#f04436' />
        <polygon points='-76,815 -131,812 -160,900' fill='#ff5446' />
        <polygon points='-76,815 -131,812 -56,757' fill='#ff5446' />
        <polygon points='20,815 -56,757 36,757' fill='#f04436' />
        <polygon points='20,815 50,907 111,812' fill='#d83427' />
        <polygon points='20,815 36,757 -56,757' fill='#f04436' />
        <polygon points='20,815 36,757 111,812' fill='#e83c2e' />
        <polygon points='50,907 111,812 140,900' fill='#bf291e' />
      </g>
      <polygon points='-90,832 -30,788 -67,878' fill='url(#bg-sheen)' />
    </svg>
  </div>
);
