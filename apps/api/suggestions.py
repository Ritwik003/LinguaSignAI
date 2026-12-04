"""Word suggestions for the in-progress word.

Fingerspelling one wrong letter ruins a whole word, so offering close matches recovers most
mistakes without needing a better classifier. Uses stdlib difflib against a compact list of
common words — no network, no dependency, and small enough to stay fast per keystroke.
"""

from difflib import get_close_matches

_WORDS = """
a about above across act add after again against age ago agree air all allow almost alone
along already also although always among and anger angry animal another answer any anyone
appear apple are area arm around arrive art ask at away baby back bad bag ball bank bar base
be beach bear beautiful because become bed been before begin behind believe bell below best
better between big bird birth bit black block blood blue board boat body book boot born both
bottle bottom box boy bread break breakfast bring brother brown build burn bus business busy
but buy by cake call calm came camp can cap car card care carry case cat catch cause cell
center century certain chair chance change cheap check child choose church city class clean
clear climb clock close cloth cloud coast coat cold college color come common company compare
computer condition consider contain continue control cook cool copy corner cost could count
country course cover cow create cross crowd cry cup cut dance danger dark date daughter day
dead deal dear death decide deep degree depend describe desert design desk detail develop
die different difficult dinner direct dirty discover dish do doctor dog dollar door double
down draw dream dress drink drive drop dry during each ear early earth east easy eat edge
education effect egg eight either else empty end enemy energy enough enter equal escape even
evening event ever every example except exercise expect explain eye face fact fail fall
family famous far farm fast fat father fear feed feel feet few field fight fill film final
find fine finger finish fire first fish fit five fix flat floor flower fly follow food foot
for force forest forget form four free fresh friend from front fruit full fun future game
garden gas gate general gentle get gift girl give glass go goal gold good grass gray great
green ground group grow guard guess guide hair half hall hand hang happen happy hard has hat
hate have head health hear heart heat heavy hello help her here hide high hill him his hit
hold hole holiday home hope horse hospital hot hotel hour house how human hundred hungry
hunt hurry hurt ice idea if important in inch include increase indeed inside instead into
iron is island issue it job join joy judge jump just keep key kick kid kill kind king kitchen
knee knife knock know lack lady lake land language large last late laugh law lay lead leaf
learn least leave left leg lend length less let letter level library lie life lift light like
line lion lip list listen little live local lock long look lose lot loud love low luck lunch
machine main make man many map mark market marry matter may me meal mean meat medicine meet
member memory men middle might mile milk mind mine minute miss mistake mix modern moment money
month moon more morning most mother mountain mouth move movie much music must my name nation
nature near neck need never new news next nice night nine no noise north nose not note nothing
notice now number ocean of off offer office often oil old on once one only open or orange
order other our out outside over own page pain paint pair paper parent park part party pass
past pay peace pen people perhaps person phone pick picture piece place plan plant play please
point police poor position possible post power practice prepare present press pretty price
print prize problem produce program promise protect proud public pull push put question quick
quiet quite race radio rain raise reach read ready real reason receive record red remember
remove repeat reply report rest result return rich ride right ring rise river road rock room
rope round rule run sad safe said sail salt same sand save say school science sea search season
seat second secret see seem sell send sense serve set seven several shake shape share sharp
she sheet shelf shine ship shirt shoe shoot shop short should show shut sick side sign silver
simple since sing single sister sit six size skin sky sleep slow small smell smile smoke snow
so soft soil soldier some son song soon sorry sound soup south space speak special speed spell
spend spring square stand star start state station stay step stick still stone stop store storm
story street strong student study subject such sudden sugar summer sun support sure surprise
sweet swim table take talk tall taste teach team tell ten test than thank that the their them
then there these they thick thin thing think third this those though thought three through
throw thus ticket tie time tiny tire to today together tomorrow tonight too tooth top total
touch toward town train travel tree trip trouble true trust try turn twelve twenty two type
uncle under understand until up upon us use usual value very view village visit voice wait
wake walk wall want war warm wash watch water wave way we wear weather week weight welcome
well west wet what wheel when where which while white who whole why wide wife wild will win
wind window wine wing winter wire wise wish with within without woman wonder wood word work
world worry worth would write wrong yard year yellow yes yesterday yet you young your
"""

WORDS = sorted(set(_WORDS.split()))


def suggest(word: str, limit: int = 3) -> list[str]:
    """Close matches for a partly mis-spelled word, uppercased to match the transcript."""
    cleaned = word.strip().lower()
    if len(cleaned) < 2:
        return []
    if cleaned in WORDS:
        return []
    matches = get_close_matches(cleaned, WORDS, n=limit, cutoff=0.6)
    return [m.upper() for m in matches]
