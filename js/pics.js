// POP OFF - picture rounds. Flags, easy ones first (rarer ones score more). Images live in img/flags/<code>.png.
(function (root) {
  const PO = root.PO = root.PO || {};
  const F = `ae United Arab Emirates|UAE|Emirates
sa Saudi Arabia|KSA|Saudi
us United States|USA|America|United States of America|US
gb United Kingdom|UK|Britain|Great Britain|England
fr France
de Germany
it Italy
es Spain
jp Japan
cn China
in India
br Brazil
ca Canada
tr Turkey|Turkiye
eg Egypt
qa Qatar
kw Kuwait
bh Bahrain
om Oman
ru Russia
kr South Korea|Korea
ar Argentina
mx Mexico
pt Portugal
nl Netherlands|Holland
au Australia
ch Switzerland
gr Greece
pk Pakistan
se Sweden
jo Jordan
lb Lebanon
iq Iraq
sy Syria
ps Palestine
ye Yemen
ma Morocco
dz Algeria
tn Tunisia
ly Libya
sd Sudan
ir Iran
za South Africa
ng Nigeria
be Belgium
ie Ireland
no Norway
dk Denmark
fi Finland
pl Poland
at Austria
ua Ukraine
id Indonesia
my Malaysia
ph Philippines
th Thailand
vn Vietnam
sg Singapore
bd Bangladesh
lk Sri Lanka
np Nepal
af Afghanistan
nz New Zealand
jm Jamaica
cu Cuba
co Colombia
cl Chile
pe Peru
ve Venezuela
uy Uruguay
hr Croatia
rs Serbia
cz Czech Republic|Czechia
hu Hungary
ro Romania
bg Bulgaria
is Iceland
il Israel
ke Kenya
et Ethiopia
gh Ghana
sn Senegal
cm Cameroon
ci Ivory Coast|Cote d'Ivoire
so Somalia
kz Kazakhstan
uz Uzbekistan
az Azerbaijan
ge Georgia
am Armenia
cy Cyprus
mt Malta
lu Luxembourg
sk Slovakia
si Slovenia
ba Bosnia and Herzegovina|Bosnia
al Albania
mk North Macedonia|Macedonia
ee Estonia
lv Latvia
lt Lithuania
by Belarus
md Moldova
mv Maldives
bt Bhutan
mm Myanmar|Burma
kh Cambodia
la Laos
mn Mongolia
kp North Korea
ec Ecuador
bo Bolivia
py Paraguay
pa Panama
cr Costa Rica
do Dominican Republic
ht Haiti
tz Tanzania
ug Uganda
rw Rwanda
zw Zimbabwe
zm Zambia
ao Angola
mz Mozambique
ml Mali
mr Mauritania
dj Djibouti
km Comoros
ne Niger
mg Madagascar
mu Mauritius
sc Seychelles
bw Botswana
na Namibia
tm Turkmenistan
kg Kyrgyzstan
tj Tajikistan
bn Brunei
fj Fiji
pg Papua New Guinea
bs Bahamas
bb Barbados
tt Trinidad and Tobago|Trinidad
gt Guatemala
hn Honduras
sv El Salvador
ni Nicaragua
bz Belize
li Liechtenstein
sm San Marino
ad Andorra
va Vatican City|Vatican
me Montenegro
xk Kosovo
er Eritrea
ss South Sudan
ga Gabon
tg Togo
bj Benin
bf Burkina Faso
sl Sierra Leone
lr Liberia
gm Gambia
cv Cape Verde|Cabo Verde
ls Lesotho
sz Eswatini|Swaziland
mw Malawi
bi Burundi
tl East Timor|Timor-Leste
ki Kiribati
ws Samoa
to Tonga
vu Vanuatu
pw Palau`.split('\n').map(l => [l.slice(0, 2), l.slice(3)]);
  PO.FLAGS = F.map(f => f[0]);
  PO.PICS = [{ t: 'Flag pictures', q: 'Whose flag is this?', pic: 'flags', a: F.map(f => f[1]), code: Object.fromEntries(F.map(f => [f[1].split('|')[0], f[0]])) }];
})(typeof window !== 'undefined' ? window : globalThis);
