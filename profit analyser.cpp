#include <iostream>
#include <iomanip>
#include <string>
#include <stdexcept>
#include <cmath>

using namespace std;

// ============================================================
// ENUMS
// ============================================================

enum class Assessment {
    JACKPOT,
    EXCELLENT,
    GOOD,
    AVERAGE,
    BAD,
    WORST_DEAL,
    INVALID
};

// ============================================================
// DATA STRUCTURES
// ============================================================

struct YieldBenchmark {
    double expectedMinPercent;
    double expectedMaxPercent;
};

struct YieldResult {
    double rawWeight;
    double processedWeight;

    double ratio;          // 1 : X
    double yieldPercent;   // processed/raw * 100

    double deviationFromExpected;
    Assessment assessment;

    string label;
    string message;
};

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

string assessmentToString(Assessment assessment) {

    switch (assessment) {

        case Assessment::JACKPOT:
            return "JACKPOT";

        case Assessment::EXCELLENT:
            return "EXCELLENT";

        case Assessment::GOOD:
            return "GOOD";

        case Assessment::AVERAGE:
            return "AVERAGE";

        case Assessment::BAD:
            return "BAD";

        case Assessment::WORST_DEAL:
            return "WORST DEAL";

        default:
            return "INVALID";
    }
}


// ============================================================
// CORE ASSESSMENT ENGINE
// ============================================================

YieldResult evaluateYield(
    double rawWeight,
    double processedWeight,
    const YieldBenchmark& benchmark
) {

    // --------------------------------------------------------
    // Input validation
    // --------------------------------------------------------

    if (!isfinite(rawWeight) ||
        !isfinite(processedWeight)) {

        throw invalid_argument(
            "Weight must be a valid numeric value."
        );
    }

    if (rawWeight <= 0) {
        throw invalid_argument(
            "Raw weight must be greater than zero."
        );
    }

    if (processedWeight <= 0) {
        throw invalid_argument(
            "Processed weight must be greater than zero."
        );
    }

    if (processedWeight > rawWeight) {
        throw invalid_argument(
            "Processed weight cannot normally exceed raw weight."
        );
    }

    if (benchmark.expectedMinPercent <= 0 ||
        benchmark.expectedMaxPercent <= 0 ||
        benchmark.expectedMinPercent >
        benchmark.expectedMaxPercent) {

        throw invalid_argument(
            "Invalid benchmark range."
        );
    }

    // --------------------------------------------------------
    // Calculations
    // --------------------------------------------------------

    double ratio = rawWeight / processedWeight;

    double yieldPercent =
        (processedWeight / rawWeight) * 100.0;

    // Distance from the middle of the expected range
    double expectedMidpoint =
        (benchmark.expectedMinPercent +
         benchmark.expectedMaxPercent) / 2.0;

    double deviation =
        yieldPercent - expectedMidpoint;

    // --------------------------------------------------------
    // Classification
    //
    // NOTE:
    // These thresholds are relative to the benchmark.
    // They should eventually be tuned per spice.
    // --------------------------------------------------------

    Assessment assessment;
    string message;

    // Far above expected range
    if (yieldPercent >=
        benchmark.expectedMaxPercent * 1.20) {

        assessment = Assessment::JACKPOT;

        message =
            "Exceptional processing yield. "
            "The recovered quantity is significantly "
            "above the expected range.";

    }

    // Above expected range
    else if (yieldPercent >=
             benchmark.expectedMaxPercent * 1.10) {

        assessment = Assessment::EXCELLENT;

        message =
            "Excellent yield. "
            "The processing result is well above "
            "the expected range.";

    }

    // Within / near expected upper range
    else if (yieldPercent >=
             benchmark.expectedMinPercent) {

        assessment = Assessment::GOOD;

        message =
            "Good yield. "
            "The processing result is within a healthy "
            "expected range.";

    }

    // Slightly below expected
    else if (yieldPercent >=
             benchmark.expectedMinPercent * 0.85) {

        assessment = Assessment::AVERAGE;

        message =
            "Average yield. "
            "Some processing loss is higher than expected.";

    }

    // Significantly below expected
    else if (yieldPercent >=
             benchmark.expectedMinPercent * 0.60) {

        assessment = Assessment::BAD;

        message =
            "Poor yield. "
            "The recovered quantity is considerably below "
            "the expected range.";

    }

    // Extremely poor
    else {

        assessment = Assessment::WORST_DEAL;

        message =
            "Very poor yield. "
            "The processing result is substantially below "
            "the expected benchmark.";
    }

    // --------------------------------------------------------
    // Return structured result
    // --------------------------------------------------------

    return {
        rawWeight,
        processedWeight,
        ratio,
        yieldPercent,
        deviation,
        assessment,
        assessmentToString(assessment),
        message
    };
}


// ============================================================
// OUTPUT
// ============================================================

void printResult(const YieldResult& result) {

    cout << "\n";
    cout << "============================================\n";
    cout << "          FARMER YIELD ANALYSIS\n";
    cout << "============================================\n";

    cout << fixed << setprecision(2);

    cout << "Raw Weight       : "
         << result.rawWeight << " kg\n";

    cout << "Processed Weight : "
         << result.processedWeight << " kg\n";

    cout << "Conversion Ratio : 1 : "
         << result.ratio << "\n";

    cout << "Yield            : "
         << result.yieldPercent << "%\n";

    cout << "Assessment       : "
         << result.label << "\n";

    cout << "Evaluation       : "
         << result.message << "\n";

    cout << "============================================\n";
}


// ============================================================
// MAIN
// ============================================================

int main() {
    char Name[20];
    cout<<"Enter your Name : ";
    cin>>Name;
    cout<<"Name of Farmer: "<<Name<<endl;
    try {

        double rawWeight;
        double processedWeight;

        // Example benchmark.
        // Replace these values with spice-specific data.
        YieldBenchmark benchmark {
            10.0,   // expected minimum yield %
            15.0    // expected maximum yield %
        };

        cout << "Enter raw spice weight (kg): ";
        cin >> rawWeight;

        cout << "Enter processed/dried spice weight (kg): ";
        cin >> processedWeight;

        if (cin.fail()) {
            throw invalid_argument(
                "Please enter numeric values only."
            );
        }

        YieldResult result =
            evaluateYield(
                rawWeight,
                processedWeight,
                benchmark
            );

        printResult(result);

    }
    catch (const exception& e) {

        cerr << "\nERROR: "
             << e.what()
             << '\n';

        return 1;
    }

    return 0;
}