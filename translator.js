import { extractPluralAffix, extractLocativeAffix, extractPossessiveAffix, ExtractionContext, extract } from "./modules/affix_extractor.js";
import { Dictionary } from "./modules/dictionary.js";
import { verbConfig } from "./modules/verb_config.js";
import { VerbalOrder } from "./modules/verbal_order.js";
import { nthToken,replaceChar } from "./modules/string.js";
import { isVerb, isVerbOfType } from "./modules/verb_type.js";

function Translate()
{    
    document.getElementById("translation").innerHTML = "";

    let text = document.getElementById("Input").value;
    text = replaceChar(text, '’', "'");
    let words = text.split(/([ .,!?])|\s+/)
                   .filter(Boolean)
                   .map(t => t.trim())
                   .filter(t => t !== "");

    let dict = new Dictionary(dictionary);
    for ( let word of words )
    {
        word = word.toLowerCase();

        // Check if the token is punctuation. Punctuation should only pass through.
        if (/[ .,!?]/.test(word)) {
            let resultMessage = "<strong>" + word + "</strong>";
            document.getElementById("translation").innerHTML += resultMessage + " | ";
            continue;
        }

        let context = new ExtractionContext(dict, word);        
        context.entry = dict.findEntry(Dictionary.ABENAKI, word);

        let result = context;
        if ( context.entry == null )
        {
            extractPluralAffix(context);
            result = context;
            console.log("Try extract plural affix for " + word + "(" + (context.entry != null? "success" : "failure") + ")");            
        }

        if ( context.entry == null )
        {
            extractLocativeAffix(context);
            result = context;         
            console.log("Try extract locative affix for " + word + "(" + (context.entry != null? "success" : "failure") + ")");
        }
        
        if ( context.entry == null )
        {
            extractPossessiveAffix(context);
            result = context;            
            console.log("Try extract possessive affix for " + word + "(" + (context.entry != null? "success" : "failure") + ")");
        }
        
        if ( context.entry == null || isVerb(result.entry.Type) )
        {
            // Must support VII properly later.
            if ( !result.entry.Type == "VII;3;s;présent" )
            {
                let results = extract(context, verbConfig);             
                result = results.length > 0 ? results[0] : null;
                console.log("Try extract verb affixes for " + word + "(" + (results.length > 0? "success" : "failure") + ")");
            }
        }

        let resultMessage = "";
        if ( result != null )
        {
            let temp = result.entry[Dictionary.FRENCH];
            resultMessage = "<strong>" + temp + "</strong>";
            resultMessage += " (";
                    
            let wordType = nthToken(result.entry.Type, ";", 0);
            if ( result.isVerb )
            {
                resultMessage += result.order.toStringShort(); + "-";    
                resultMessage += "[" + wordType;  
                if ( result.order == VerbalOrder.INDEPENDENT )  
                {
                    resultMessage += result.isDefinite?"d":"i";
                }
                resultMessage += ";";
                resultMessage += result.person.toStringShort();
                resultMessage += result.tense.toLocaleLowerCase() + "]";

            }
            else
            {
                resultMessage += "[" + wordType;
                resultMessage += "]";                
                resultMessage +=
                    (result.isLocative ? " (locatif)" : "") 
                    + (result.isPlural ? " (pluriel)" : "") 
                    + (result.isPossessive ? " (possessif)" : "") 
                    + (result.person ? " (personne " + result.person + ")" : "");
            }
            resultMessage += ")";
        }
        else
        {
            // Untranslatable words are highlighted in red
            resultMessage = '<span style="color: red;">' + word + '</span>';
        }
        document.getElementById("translation").innerHTML += resultMessage + " | ";
    }

    console.log(words);
}
    
document.getElementById('translate-button').addEventListener('click', Translate);